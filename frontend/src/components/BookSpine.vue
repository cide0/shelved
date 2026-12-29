<script setup lang="ts">
// The spine of a book as it is seen on the shelf: rounded, with the title from bottom to top. Nothing is between the
// title and the design of the spine, so its color depends on what is behind it.
import { computed } from 'vue'
import type { Book } from '../../../shared/books.ts'
import { colorsOf, drawingOf, letteringOf, titleColorsOf, type Covered } from '../covers.ts'
import { outlineWidth } from '../spineColors.ts'
import { widthOf } from '../textWidth.ts'
import { rowHeight, spineEdge, titleRows } from '../titleRows.ts'
import CoverLettering from './CoverLettering.vue'
import ReadingTint from './ReadingTint.vue'

const { book, width, scale = 1 } = defineProps<{
  book: Covered & Pick<Book, 'title' | 'spineColor' | 'textColor'>
  width: number
  /** Bigger than on the shelf, with everything on it. */
  scale?: number
  /** Its owner is reading it. */
  glowing?: boolean
}>()

const drawing = computed(() => drawingOf(book, 'spine'))
const colors = computed(() => colorsOf(book, 'spine'))
/** The shelf makes a book brighter with `--gain`. A filter would do the same, but the letters would seem to move. */
const brightened = (color: string) =>
  `color(from ${color} srgb ${['r', 'g', 'b'].map((part) => `min(1, ${part} * var(--gain, 1))`).join(' ')})`
/** Only on an own cover, which has its own font and size for the title. */
const lettering = computed(() => {
  const own = letteringOf(book, 'spine')
  return own && { ...own, ink: brightened(own.ink), outline: own.outline && brightened(own.outline) }
})

/** The one of the app, as in the style below. */
const font = { id: 'figtree', family: "'Figtree Variable', system-ui, sans-serif" }
/** The free space below the title, and the one above and below it together. */
const [end, margin] = [8, 17]
/** Always worked out for the size on the shelf, so that nothing changes when the book gets bigger. */
const title = computed(() => {
  const along = book.height - margin
  const across = width - 2 * spineEdge
  const room = { largest: 14, readable: 7, along, across, line: rowHeight }
  return titleRows(book.title, room, (text) => widthOf(text, 700, font))
})
/** How far the rows are apart. A single one is as high as its letters. */
const line = computed(() => (title.value.rows.length > 1 ? rowHeight : 1))
/** From the middle of a row to the lower end of its letters. Several rows also leave room for a "g" in the last one. */
const below = computed(() => (title.value.rows.length > 1 ? 0.3 : 0.35))

const titleColors = computed(() => {
  const { size, rows, longest } = title.value
  const [across, along] = [(rows.length * line.value * size) / width, (longest * size) / book.height]
  return titleColorsOf(book, { x: (1 - across) / 2, y: 1 - end / book.height - along, width: across, height: along })
})
/** All outlines are below all letters, so that no row covers a part of the one next to it. */
const layers = computed(() => (titleColors.value.outline ? ['outline', 'letters'] : ['letters']))
</script>

<template>
  <span
    class="spine"
    :style="{
      '--width': `${width * scale}px`,
      height: `${book.height * scale}px`,
      padding: `${end * scale}px 0`,
      backgroundColor: colors.ground,
      '--drawing': drawing,
    }"
  >
    <!-- Below the title, which stays as clear as on other books. -->
    <ReadingTint v-if="glowing" :title="book.title" />
    <template v-if="lettering">
      <CoverLettering :lettering="lettering" />
      <span class="hidden">{{ book.title }}</span>
    </template>
    <template v-else-if="book.title">
      <!-- A drawing, as a browser moves the rows of a normal text to whole pixels, which can be seen on small ones. -->
      <svg
        class="title"
        :style="{
          fontSize: `${title.size * scale}px`,
          width: `${title.rows.length * line}em`,
          height: `${title.longest}em`,
          color: brightened(titleColors.ink),
          '--outline': titleColors.outline && brightened(titleColors.outline),
        }"
        aria-hidden="true"
      >
        <g transform="rotate(-90)">
          <g v-for="layer in layers" :key="layer" :class="layer" :stroke-width="`${outlineWidth}em`">
            <text
              v-for="(row, i) in title.rows"
              :key="i"
              :x="`${-title.longest}em`"
              :y="`${(i + 0.5) * line + below}em`"
            >{{ row }}</text>
          </g>
        </g>
      </svg>
      <span class="hidden">{{ book.title }}</span>
    </template>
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

  position: relative;
  display: flex;
  overflow: hidden;
  /* It clips the same, but nothing can scroll in it. That is less work for a browser with each step of the zoom. */
  overflow: clip;
  width: var(--width);
  align-items: center;
  justify-content: flex-end;
  border-radius: 50% / var(--top) var(--top) var(--bottom) var(--bottom);
  background-image: var(--shading), var(--drawing, none);
  background-size: 100% 100%;
  /* The shadow always falls down, however the book is turned. A lifted book sets its own depth and blur. */
  box-shadow: calc(var(--down-x, 0) * var(--depth, 3px)) calc(var(--down-y, 1) * var(--depth, 3px)) var(--blur, 4px)
    color-mix(in srgb, var(--color-shadow) 55%, transparent);
  font-weight: 700;
  writing-mode: vertical-rl;
}

/* Otherwise the light on something so slim would hardly be seen on the shelf. */
.spine .tint {
  --line: calc(var(--width) * 0.045);
  --over: 1;
}

/* Each row runs from bottom to top. It is above the brighter ground, see ShelfBook. */
.title {
  position: relative;
  overflow: visible;
  flex: none;
  fill: currentcolor;
  pointer-events: none;
  /* Otherwise a browser may round the width of each letter, and the title is longer than it was measured. */
  text-rendering: geometricPrecision;
  writing-mode: horizontal-tb;
}

.outline {
  stroke: var(--outline);
  stroke-linejoin: round;
}
</style>
