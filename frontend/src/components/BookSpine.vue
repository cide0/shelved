<script setup lang="ts">
// The spine of a book as it is seen on the shelf: rounded, with the title from bottom to top. On an unboxed or own
// cover, the title is on a small plain label.
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'
import type { Book } from '../../../shared/books.ts'
import { colorsOf, drawingOf, letteringOf, type Covered } from '../covers.ts'
import { titleSize } from '../shelf.ts'
import CoverLettering from './CoverLettering.vue'

const {
  book,
  scale = 1,
  titleSize: knownSize,
} = defineProps<{
  book: Covered & Pick<Book, 'title' | 'spineColor' | 'textColor' | 'loan'>
  width: number
  /** Bigger than on the shelf, with everything on it. */
  scale?: number
  /** The size of the title on the shelf. Without it, it is worked out here. */
  titleSize?: number
}>()

const title = useTemplateRef('title')
const fittingSize = ref(14)
const size = computed(() => knownSize ?? fittingSize.value)

const drawing = computed(() => drawingOf(book, 'spine'))
const colors = computed(() => colorsOf(book, 'spine'))
/** Only on an own cover, which has its own font and size for the title. */
const lettering = computed(() => letteringOf(book, 'spine'))
/** Of the label, above and below the title together. */
const labelPadding = computed(() => (drawing.value ? 10 : 0))

function fitTitle() {
  if (knownSize) return
  // Also counts what is cut off.
  const length = (title.value?.scrollHeight ?? 0) - labelPadding.value
  fittingSize.value = titleSize((length * 14) / size.value, book.height - labelPadding.value)
}

onMounted(() => {
  fitTitle()
  // Until the font is loaded, the titles have the width of another one.
  void document.fonts?.ready.then(fitTitle)
})
watch([() => book.title, labelPadding], fitTitle, { flush: 'post' })
</script>

<template>
  <span
    class="spine"
    :class="{ borrowed: book.loan?.kind === 'borrowed', thin: width < 32, unboxed: drawing && !lettering, own: lettering }"
    :style="{
      '--enlarged': scale,
      '--width': `${width * scale}px`,
      height: `${book.height * scale}px`,
      padding: `${8 * scale}px 0`,
      backgroundColor: colors.ground,
      color: colors.ink,
      '--ground': colors.ground,
      '--drawing': drawing,
    }"
  >
    <template v-if="lettering">
      <CoverLettering :lettering="lettering" />
      <i class="shade"></i>
      <span class="hidden">{{ book.title }}</span>
    </template>
    <span v-else-if="book.title" ref="title" class="title" :style="{ fontSize: `${size * scale}px` }">{{ book.title }}</span>
  </span>
</template>

<style scoped>
.spine {
  --dark: var(--color-shadow);
  --light: var(--color-text);
  /* The curved ends. The 3D book makes them straight while it is pulled out. */
  --top: calc(var(--width) * 0.11 * var(--curve, 1));
  --bottom: calc(var(--width) * 0.05 * var(--curve, 1));

  --shading: linear-gradient(
    90deg,
    color-mix(in srgb, var(--dark) 52%, transparent),
    color-mix(in srgb, var(--dark) 20%, transparent) 9%,
    color-mix(in srgb, var(--light) 10%, transparent) 22%,
    color-mix(in srgb, var(--light) 30%, transparent) 36%,
    color-mix(in srgb, var(--light) 10%, transparent) 50%,
    color-mix(in srgb, var(--dark) 6%, transparent) 66%,
    color-mix(in srgb, var(--dark) 30%, transparent) 88%,
    color-mix(in srgb, var(--dark) 58%, transparent)
  );

  display: flex;
  overflow: hidden;
  width: var(--width);
  align-items: center;
  justify-content: flex-end;
  border-radius: 50% / var(--top) var(--top) var(--bottom) var(--bottom);
  background-image: var(--shading), var(--drawing, none);
  background-size: 100% 100%;
  /* The shadow always falls down, however the book is turned. A lifted book sets its own depth and blur. */
  box-shadow:
    var(--frame, 0 0 transparent),
    calc(var(--down-x, 0) * var(--depth, 3px)) calc(var(--down-y, 1) * var(--depth, 3px)) var(--blur, 4px)
      color-mix(in srgb, var(--color-shadow) 55%, transparent);
  font-weight: 700;
  line-height: 1.25;
  text-orientation: sideways;
  white-space: nowrap;
  writing-mode: vertical-rl;
}

/* Not owned: a purple border between two dark lines, so that it also stands out on purple books. */
.borrowed {
  --line: calc(1px * var(--enlarged));
  --frame:
    inset 0 0 0 var(--line) var(--color-surface), inset 0 0 0 calc(4 * var(--line)) var(--color-accent),
    inset 0 0 0 calc(6 * var(--line)) var(--color-surface);
}

/* Leaves room for the title. */
.borrowed.thin {
  --frame:
    inset 0 0 0 var(--line) var(--color-surface), inset 0 0 0 calc(3 * var(--line)) var(--color-accent),
    inset 0 0 0 calc(4 * var(--line)) var(--color-surface);
}

/* From bottom to top. */
.title {
  overflow: hidden;
  max-height: 100%;
  rotate: 180deg;
  text-overflow: ellipsis;
  /* Otherwise a browser may round the width of each letter, and a smaller title is not shorter. */
  text-rendering: geometricPrecision;
}

/* An own cover looks the same as where it was made: its label is as round as the rest of the spine. The border of a
   borrowed book is above it. */
.own {
  position: relative;
  background-image: var(--drawing);
}

.shade {
  position: absolute;
  border-radius: inherit;
  background: var(--shading);
  box-shadow: var(--frame, none);
  inset: 0;
}

/* The label. It never covers the border of a borrowed book. */
.unboxed .title {
  padding: calc(5px * var(--enlarged)) calc(2px * var(--enlarged));
  border-radius: calc(3px * var(--enlarged));
  background: linear-gradient(var(--ground) 0 0) center / min(100%, var(--room, 100%)) 100% no-repeat;
  line-height: 1;
}

.unboxed.borrowed {
  --room: calc(var(--width) - 14 * var(--line));
}

.unboxed.borrowed.thin {
  --room: calc(var(--width) - 10 * var(--line));
}
</style>
