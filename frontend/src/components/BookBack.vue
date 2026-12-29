<script setup lang="ts">
// The summary from Google Books or Hardcover on the back of a closed book. A long one gets smaller letters first. If
// it still doesn't fit, it ends with "…".
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { TextPiece } from '../../../shared/books.ts'
import type { CoverFont } from '../../../shared/designs.ts'
import type { Layout } from '../opening/layout.ts'
import { cutText, lengthOf } from '../opening/summary.ts'
import GoogleLink from './GoogleLink.vue'
import GoogleNote from './GoogleNote.vue'

const { summary, layout, labelled, font } = defineProps<{
  title: string
  summary: TextPiece[]
  /** The edition at Google Books that the summary comes from. */
  googleId?: string
  /** The address of the book at Hardcover instead, if the summary is from there. */
  hardcoverUrl?: string
  layout: Layout
  /** Puts it on a plain label, as the back has a pattern. */
  labelled?: boolean
  /** The one of an own cover. It has no label, and the text is where it was when the cover was made. */
  font?: CoverFont
}>()
const emit = defineEmits<{
  /** The link has got the focus of the keyboard. */
  reached: []
}>()

const paragraph = useTemplateRef('paragraph')
const length = ref(Infinity)
const shown = computed(() => cutText(summary, length.value))
// The closed book is smaller than its layout. On the screen, the letters always have at least 12 pixels.
const smallest = computed(() => {
  const readable = (12 / layout.closedSize) * (font?.size ?? 1)
  // As in designs/text.ts, so that an own cover shows as much of it as when it was made.
  return font ? Math.max(readable, layout.width * (5.6 / 160) * font.size) : readable
})
const largest = computed(() =>
  // As in designs/text.ts.
  font ? layout.width * (7.6 / 160) * font.size : Math.min(20, Math.max(15, layout.width * 0.042)),
)
const size = ref(0)

let runs = 0
/** Tries it out. The browser only paints when all of it is done. */
async function fit() {
  const own = ++runs
  const fits = async () => {
    await nextTick()
    // Something has changed in the meantime, and it is tried out again.
    if (own !== runs) return true
    const { scrollHeight = 0, clientHeight = 0 } = paragraph.value ?? {}
    return scrollHeight <= clientHeight + 1
  }
  length.value = Infinity
  size.value = Math.max(smallest.value, largest.value)
  while (!(await fits())) {
    if (size.value > smallest.value) {
      size.value = Math.max(smallest.value, size.value - 0.5)
      continue
    }
    let [fitting, tooLong] = [0, lengthOf(summary)]
    while (tooLong - fitting > 1) {
      length.value = Math.floor((fitting + tooLong) / 2)
      const isFitting = await fits()
      if (own !== runs) return
      if (isFitting) fitting = length.value
      else tooLong = length.value
    }
    length.value = fitting
    return
  }
}
onMounted(fit)
watch(() => [layout, summary, labelled, font], fit)
watch(
  () => font,
  async () => {
    if (!font || !document.fonts) return
    const text = summary.map((piece) => piece.text).join('')
    await document.fonts.load(`${font.plain} 16px ${font.family}`, text).catch(() => {})
    void fit()
  },
  { immediate: true },
)

const focus = ({ target }: FocusEvent) => (target as Element).matches(':focus-visible') && emit('reached')
</script>

<template>
  <div class="content" :class="{ labelled: labelled && !font, own: font }" :style="{ '--closed-size': layout.closedSize }">
    <p
      ref="paragraph"
      :style="{
        fontSize: `${size}px`,
        ...(font && { fontFamily: font.family, fontWeight: font.plain, lineHeight: 1.3 * font.line, '--bold': font.bold }),
      }"
    >
      <span v-for="(piece, i) in shown" :key="i" :class="{ bold: piece.bold, italic: piece.italic }">{{ piece.text }}</span>
    </p>
    <!-- A click on the link does not open the book. Pressing it does not focus it, as it may only be dragged. -->
    <GoogleNote v-if="googleId" class="note">
      <GoogleLink :id="googleId" class="link" :title="title" @mousedown.prevent @click.stop @focus="focus" />
    </GoogleNote>
    <a
      v-else
      class="note link"
      :href="hardcoverUrl"
      target="_blank"
      rel="noopener noreferrer"
      @mousedown.prevent
      @click.stop
      @focus="focus"
    >
      Hardcover<span class="hidden">: {{ title }}</span>
    </a>
  </div>
</template>

<style scoped>
.content {
  position: absolute;
  display: flex;
  flex-direction: column;
  padding: 9% 13% 7% 10%;
  color: var(--on-book);
  /* Less with a higher link, so that the text always has the same space. */
  gap: calc(62px - 44px / var(--closed-size));
  inset: 0;
}

/* Only as high as its text, so that the pattern can be seen around it. */
.labelled {
  max-height: 84%;
  padding: 6%;
  border: 2px solid var(--on-book);
  border-radius: 4px;
  background: var(--book);
  box-shadow: 0 0 0 5px var(--book);
  inset: 8% 10% auto;
}

/* The same place as in designs/text.ts. The shapes around it were placed with it in mind. */
.own {
  max-height: 69%;
  padding: 3.5% 5% 2%;
  gap: 4px;
  inset: 7.5% 11.25% auto;
}

/* The thin outline from designs/text.ts, for letters on a shape. On the color of the back, it can't be seen. */
.own p,
.own .link {
  text-shadow:
    -0.04em -0.04em var(--book),
    0.04em -0.04em var(--book),
    -0.04em 0.04em var(--book),
    0.04em 0.04em var(--book);
}

p {
  overflow: hidden;
  min-height: 0;
  flex: 1 1 auto;
  margin: 0;
  font-weight: 500;
  line-height: 1.45;
  overflow-wrap: break-word;
  white-space: pre-line;
}

.bold {
  font-weight: var(--bold, 700);
}

.italic {
  font-style: italic;
}

.note {
  flex: none;
  align-self: flex-start;
  color: inherit;
}

/* On the screen, it is as high as a finger needs. */
.link {
  display: inline-flex;
  align-items: center;
  min-height: calc(44px / var(--closed-size));
  color: inherit;
  font-size: 0.9375rem;
  font-weight: 700;
  text-underline-offset: 4px;
}

.link:focus-visible {
  outline-color: currentcolor;
}
</style>
