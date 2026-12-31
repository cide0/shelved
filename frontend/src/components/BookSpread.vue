<script setup lang="ts">
// The open book: the pages on both sides, or a single one on phones, and the sheet that is just turning.
import { computed } from 'vue'
import type { Book } from '../../../shared/books.ts'
import type { Rating } from '../../../shared/friends.ts'
import { inBook } from '../bookmarks.ts'
import { colorsOf } from '../covers.ts'
import type { Fit } from '../opening/firstPage.ts'
import { lastSpread, leftPage, rightPage, type Page, type PageEvents } from '../opening/pages.ts'
import { coveredByCover, shadows, type Shadow } from '../opening/sheet.ts'
import { bookmarkAcross, bookmarkDepth, bookmarkWidth, coverLift, coverSizeOf, type Layout } from '../opening/layout.ts'
import BookFront from './BookFront.vue'
import BookmarkTab from './BookmarkTab.vue'
import BookPage from './BookPage.vue'
import ReadingTint from './ReadingTint.vue'
import RoundSpine from './RoundSpine.vue'
import TurningSheet from './TurningSheet.vue'

const { book, pages, layout, cover, position, width, scale, page } = defineProps<{
  book: Book
  pages: Page[]
  /** Those of the user and their friends. */
  ratings: Rating[]
  picture?: string
  /** Whether the picture is still on its way. */
  loading?: boolean
  width: number
  scale: number
  layout: Layout
  /** How far the cover is open, from 0 to 1. */
  cover: number
  /** The spread that is open. While a page turns, it is between two of them. */
  position: number
  /** The page that the user is on in the real book, if it is theirs to read. */
  page?: number
  /** They can pull out the bookmark right now. */
  pullable?: boolean
  /** They have done so. */
  isMarkOut?: boolean
}>()
const emit = defineEmits<PageEvents & { bookmark: [] }>()
/** Of the texts on the first page. */
const textSize = defineModel<Fit>('textSize')

const single = computed(() => layout.single)
const last = computed(() => lastSpread(pages, single.value))
const spread = computed(() => Math.floor(position))
const turned = computed(() => position - spread.value)

/** Everything a page needs to know. The turning sheet shows the same pages. */
const right = (spread: number) => ({
  page: rightPage(pages, spread, single.value),
  back: single.value && spread > 0,
  next: spread < last.value,
})
const left = (spread: number) => ({
  page: leftPage(pages, spread, single.value),
  left: true,
  back: !single.value && spread > 0,
})

/** The turning sheet has none of these. */
const listeners: { [Name in keyof PageEvents]: (...values: PageEvents[Name]) => void } = {
  turn: (direction) => emit('turn', direction),
  write: (kind, entry) => emit('write', kind, entry),
  remove: (kind, entry) => emit('remove', kind, entry),
  like: (quote) => emit('like', quote),
  likers: (quote) => emit('likers', quote),
  raters: () => emit('raters'),
  comment: () => emit('comment'),
  retry: () => emit('retry'),
}

const shade = computed(() => (cover < 1 ? shadows(cover, true) : shadows(turned.value)))
const shadowOf = ({ strength, reach }: Shadow) => ({ '--shade': strength, '--reach': `${reach * 100}%` })
/** The shadow of the whole book on what is behind it. It grows with the cover, as the closed book has none. */
const behind = computed(() => ({
  opacity: cover,
  '--opened': single.value ? 0 : coveredByCover(cover),
}))
// The closed book is in the middle of the screen, and so is the fold of the open one.
const moved = computed(() => (single.value ? 0 : (layout.width / 2) * cover))
/** The cover is bigger than the pages, by the same share as the closed book was in front of the user. */
const coverSize = computed(() => coverSizeOf(layout))
const rims = computed(() => ({
  '--cover-size': coverSize.value,
  '--rim-x': `${layout.width * (coverSize.value - 1)}px`,
  '--rim-y': `${(layout.height * (coverSize.value - 1)) / 2}px`,
}))
/** At the same place as in the closed book, behind the pages. */
const mark = computed(() => {
  const found = inBook(page === undefined ? book : { ...book, page })
  if (!found) return
  const size = coverSize.value
  const own = bookmarkWidth(layout)
  const across = (layout.width * (size - 1)) / 2 + layout.width * bookmarkAcross * size
  const depth = coverLift - bookmarkDepth(found.at, width * scale) * size
  return {
    look: { bookmark: found.bookmark, page: page === undefined ? undefined : found.page, width: own },
    place: {
      left: `${(layout.width - own) / 2}px`,
      transform: `translate3d(${across}px, ${(layout.height * (1 - size)) / 2}px, ${depth}px) scale(${size})`,
    },
  }
})
/** The right pages lie on the back of the cover. On an own cover, it has its own color. */
const backColor = computed(() => colorsOf(book, 'back').ground)
/** On phones, the spine folds away under the page. */
const spineAngle = computed(() => (single.value ? -90 * Math.min(1, Math.max(0, (cover - 0.15) / 0.5)) : 0))
/** Its owner is reading it. */
const glowing = computed(() => book.reading === 'now')
/** Of a page, and of the cover around it. */
const shape = computed(() => layout.width / layout.height)
</script>

<template>
  <!-- It is always behind the cover and the pages, and disappears under them. -->
  <div v-if="cover < 1" class="under" :style="{ '--thickness': `${width * scale}px`, transform: `translateX(${moved}px)` }">
    <div :style="{ transform: `rotateY(${spineAngle}deg) scale3d(${coverSize}, ${coverSize}, ${coverSize})` }">
      <RoundSpine class="spine" v-bind="{ book, width, scale, glowing }" />
    </div>
  </div>
  <div class="spread" :style="{ transform: `translateX(${moved}px)`, ...rims }">
    <div class="behind" :style="behind" />
    <BookmarkTab
      v-if="mark"
      class="mark"
      v-bind="mark.look"
      :style="mark.place"
      :pullable="Boolean(pullable)"
      :is-out="Boolean(isMarkOut)"
      @open="emit('bookmark')"
    />
    <div v-if="!single && cover === 1" class="half left">
      <ReadingTint v-if="glowing" class="rim" :title="book.title" side="front" :shape="shape" />
      <BookPage v-model:size="textSize" :book="book" :ratings="ratings" v-bind="left(spread)" v-on="listeners" />
      <i class="shade" :style="shadowOf(shade.left)" />
    </div>
    <div class="half right" :style="{ '--book': backColor }">
      <ReadingTint v-if="glowing" class="rim" :title="book.title" side="back" :shape="shape" :before="shape" />
      <BookPage
        v-model:size="textSize"
        :book="book"
        :ratings="ratings"
        v-bind="right(turned ? spread + 1 : spread)"
        v-on="listeners"
      />
      <i class="shade" :style="shadowOf(shade.right)" />
    </div>
    <TurningSheet v-if="cover < 1" stiff :width="layout.width" :part="cover" :single="single">
      <template #front><BookFront class="front" :book="book" :picture="picture" :loading="loading" :shape="shape" :glowing="glowing" :spine="width / book.height" /></template>
      <template #back>
        <ReadingTint v-if="glowing" class="rim left" :title="book.title" side="front" :shape="shape" />
        <BookPage :size="textSize" :book="book" :ratings="ratings" v-bind="single ? { page: 'cover', left: true } : left(spread)" />
      </template>
    </TurningSheet>
    <TurningSheet v-else-if="turned" :width="layout.width" :part="turned" :single="single">
      <template #front><BookPage :size="textSize" :book="book" :ratings="ratings" v-bind="right(spread)" /></template>
      <template #back><BookPage :size="textSize" :book="book" :ratings="ratings" v-bind="left(spread + 1)" /></template>
    </TurningSheet>
  </div>
</template>

<style scoped>
.under,
.spread {
  position: absolute;
  top: var(--top);
  left: var(--left);
  width: var(--width);
  height: var(--height);
  transform-style: preserve-3d;
}

.under {
  pointer-events: none;
}

.under > div {
  position: absolute;
  inset: 0;
  transform-origin: 0 50%;
  transform-style: preserve-3d;
}

.spine {
  position: absolute;
  left: calc((var(--width) - var(--thickness)) / 2);
  height: 100%;
  transform: translateZ(calc(var(--thickness) / -2)) rotateY(-90deg) translateZ(calc(var(--width) / 2));
}

.front {
  inset: 0;
}

.mark {
  transform-origin: 50% 100%;
}

.half {
  position: absolute;
  inset: 0;
}

.half.left {
  transform: translateX(-100%);
}

/* One for both sides and below them. If each side had its own, the one of the right side would lie on the left page. */
.behind {
  position: absolute;
  border-radius: 8px;
  box-shadow: 0 22px 50px color-mix(in srgb, var(--color-shadow) 55%, transparent);
  inset: calc(var(--rim-y) * -1) calc(var(--rim-x) * -1) calc(var(--rim-y) * -1)
    calc((var(--width) + var(--rim-x)) * -1 * var(--opened));
  pointer-events: none;
}

/* The cover below the pages. */
.half::before,
.rim {
  position: absolute;
  border-radius: 0 8px 8px 0;
  inset: calc(var(--rim-y) * -1) calc(var(--rim-x) * -1) calc(var(--rim-y) * -1) 0;
}

.half::before {
  background: var(--book);
  content: '';
}

.half.left::before,
.left .rim,
.rim.left {
  border-radius: 8px 0 0 8px;
  inset: calc(var(--rim-y) * -1) 0 calc(var(--rim-y) * -1) calc(var(--rim-x) * -1);
}

/* The shadow of a turning page. It is an element for the same reason as in TurningSheet. */
.shade {
  --brown: hsl(from var(--color-oak-dark) h 58% 7%);

  position: absolute;
  background: linear-gradient(
    var(--to, 90deg),
    hsl(from var(--brown) h s l / 0.4),
    hsl(from var(--brown) h s l / 0.32) calc(var(--reach) * 0.35),
    hsl(from var(--brown) h s l / 0.12) calc(var(--reach) * 0.72),
    hsl(from var(--brown) h s l / 0) var(--reach)
  );
  inset: 0;
  opacity: var(--shade);
  pointer-events: none;
}

.left .shade {
  --to: 270deg;
}
</style>
