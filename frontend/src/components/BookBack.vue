<script setup lang="ts">
// The summary from Google Books on the back of a closed book. A long one gets smaller letters first. If it
// still doesn't fit, it ends with "…".
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { TextPiece } from '../../../shared/books.ts'
import type { Layout } from '../opening/layout.ts'
import { cutText, lengthOf } from '../opening/summary.ts'
import GoogleLink from './GoogleLink.vue'
import GoogleNote from './GoogleNote.vue'

const { summary, layout, labelled } = defineProps<{
  title: string
  summary: TextPiece[]
  /** The edition that the summary comes from. */
  googleId: string
  layout: Layout
  /** Puts it on a plain label, as the back has a pattern. */
  labelled?: boolean
}>()
const emit = defineEmits<{
  /** The link has got the focus of the keyboard. */
  reached: []
}>()

const paragraph = useTemplateRef('paragraph')
const length = ref(Infinity)
const shown = computed(() => cutText(summary, length.value))
// The closed book is smaller than its layout. On the screen, the letters always have at least 12 pixels.
const smallest = computed(() => 12 / layout.closedSize)
const size = ref(0)

/** Tries it out. The browser only paints when all of it is done. */
async function fit() {
  const fits = async () => {
    await nextTick()
    const { scrollHeight = 0, clientHeight = 0 } = paragraph.value ?? {}
    return scrollHeight <= clientHeight + 1
  }
  length.value = Infinity
  size.value = Math.max(smallest.value, Math.min(20, Math.max(15, layout.width * 0.042)))
  while (!(await fits())) {
    if (size.value > smallest.value) {
      size.value = Math.max(smallest.value, size.value - 0.5)
      continue
    }
    let [fitting, tooLong] = [0, lengthOf(summary)]
    while (tooLong - fitting > 1) {
      length.value = Math.floor((fitting + tooLong) / 2)
      if (await fits()) fitting = length.value
      else tooLong = length.value
    }
    length.value = fitting
    return
  }
}
onMounted(fit)
watch(() => [layout, summary, labelled], fit)

const focus = ({ target }: FocusEvent) => (target as Element).matches(':focus-visible') && emit('reached')
</script>

<template>
  <div class="content" :class="{ labelled }" :style="{ '--closed-size': layout.closedSize }">
    <p ref="paragraph" :style="{ fontSize: `${size}px` }">
      <span v-for="(piece, i) in shown" :key="i" :class="{ bold: piece.bold, italic: piece.italic }">{{ piece.text }}</span>
    </p>
    <!-- A click on the link does not open the book. Pressing it does not focus it, as it may only be dragged. -->
    <GoogleNote class="note">
      <GoogleLink :id="googleId" class="link" :title="title" @mousedown.prevent @click.stop @focus="focus" />
    </GoogleNote>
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
  font-weight: 700;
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
