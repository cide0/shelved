<script setup lang="ts">
// The closed book as a 3D box, with its cover, rounded spine, back and the edges of its pages. OpenBook
// says where it is. Its depth is the width of the spine, enlarged as much as its height.
import { computed, onMounted, useTemplateRef, watch } from 'vue'
import type { AtGoogle, Book } from '../../../shared/books.ts'
import type { SuggestionDetails } from '../../../shared/recommendations.ts'
import { bookmarkSize, inBook } from '../bookmarks.ts'
import { colorsOf, drawingOf, fontOf } from '../covers.ts'
import { placingAt, type CloseUp } from '../opening/closeUp.ts'
import type { Moving } from '../opening/glide.ts'
import {
  bookmarkAcross,
  bookmarkDepth,
  bookmarkWidth,
  placingToCss,
  viewDistance,
  type Flight,
  type Layout,
  type Placing,
} from '../opening/layout.ts'
import { bulgeOf, pagesOutline } from '../opening/spineArc.ts'
import { markEdgeFilter, shelfBookmark } from '../shelf.ts'
import BookBack from './BookBack.vue'
import BookFront from './BookFront.vue'
import BookmarkTab from './BookmarkTab.vue'
import ReadingTint from './ReadingTint.vue'
import RoundSpine from './RoundSpine.vue'

const { book, atGoogle, atHardcover, layout, width, scale, placing, out, brightness, opacity, closeUp, detail, sealed, tile, angle, arrived = 1, picture, page } = defineProps<{
  book: Book
  picture?: string
  /** Whether the picture is still on its way. */
  loading?: boolean
  /** As soon as it is known. */
  atGoogle?: AtGoogle
  /** The summary from there, if Google Books has none. */
  atHardcover?: SuggestionDetails['atHardcover']
  layout: Layout
  width: number
  scale: number
  placing: Placing
  /** How far it is pulled out of the shelf, from 0 to 1. Until then, only its spine is there. */
  out: number
  /** Both are those of the spine on the shelf, where 1 is normal. A lent book is faded there. */
  brightness: number
  opacity: number
  /** How the user has zoomed in on it. */
  closeUp: CloseUp
  /** For how many times its size it is drawn, so that it is sharp from close up. It looks the same otherwise. */
  detail: number
  /** It can only be turned and not opened, so nothing on it says so. */
  sealed?: boolean
  /** The picture of its cover in the list that it comes from. */
  tile?: HTMLElement
  /** How far it is tilted on the shelf, in degrees. */
  angle?: number
  /** How far it has come from either of them, from 0 to 1. */
  arrived?: number
  /** The page that the user is on, if the book is theirs to read. */
  page?: number
  /** They can pull out the bookmark right now. */
  pullable?: boolean
}>()
const emit = defineEmits<{
  open: []
  /** The bookmark was pulled out. */
  bookmark: []
  /** The link on the back was reached with the keyboard. */
  showBack: []
}>()

// The whole book reacts to clicks, but only the front is a button, as the back has a link of its own.
const front = useTemplateRef('front')
const button = computed(() => (sealed ? {} : { role: 'button', tabindex: 0, 'aria-label': `Open ${book.title}` }))

const summary = computed(() => {
  if (atGoogle?.summary && atGoogle.summaryId) return { summary: atGoogle.summary, googleId: atGoogle.summaryId }
  return atHardcover ? { summary: atHardcover.summary, hardcoverUrl: atHardcover.url } : undefined
})

const shape = computed(() => layout.width / layout.height)
const drawing = computed(() => drawingOf(book, 'back', shape.value))
/** On an own cover, the back and the spine have their own colors. */
const colors = computed(() => colorsOf(book, 'back'))
const spineColor = computed(() => colorsOf(book, 'spine').ground)

/** Its owner is reading it. */
const glowing = computed(() => book.reading === 'now')

const thickness = computed(() => width * scale)
const outline = computed(() => ({ clipPath: pagesOutline(thickness.value) }))
const pages = computed(() => ({ clipPath: pagesOutline(thickness.value - 8) }))

/**
 * The bookmark lies between the pages. On the shelf, where only the spine can be seen, its width runs to the left and up
 * instead of straight to the back, see `shelfBookmark`. That gets less while the book turns.
 */
const mark = computed(() => {
  const found = inBook(page === undefined ? book : { ...book, page })
  if (!found) return
  const { at, bookmark } = found
  const whole = bookmarkWidth(layout)
  const left = layout.width * (0.5 + bookmarkAcross) - whole / 2
  const depth = thickness.value / 2 - bookmarkDepth(at, thickness.value)
  const part = tile ? 1 : arrived
  if (part === 1) {
    const shown = page === undefined ? undefined : found.page
    return { look: { bookmark, page: shown, width: whole }, place: { left: 0, transform: `translate3d(${left}px, 0, ${depth}px)` } }
  }

  const mix = (from: number, to: number) => from + (to - from) * part
  const onShelf = shelfBookmark(at, { width, height: book.height }, angle)
  const size = mix(onShelf.width * scale, whole)
  // It is drawn about as big as it is on the screen, as a browser makes a rough picture out of a much bigger one.
  const own = (size * placing.size) / layout.closedSize
  // Where one pixel of its width and of its height go. The front of the book is at the right on the shelf.
  const x = Math.max(0.001, (whole * part) / own)
  const y = mix(-onShelf.up * scale, 0) / own
  const z = mix(onShelf.across * scale, 0) / own
  const high = size / own
  // On the shelf, it is also deeper in the book, and goes on behind the curved end of the spine.
  const lower = mix(((onShelf.width * bookmarkSize.head) / bookmarkSize.width - onShelf.head) * scale, 0)
  const end = onShelf.below * scale * (1 - out) - lower
  const [front, back] = [end / high, (end - own * y) / high]
  const deeper = Math.max(0, front, back)
  // The way to the side, but in the pixels of the slanted picture.
  const edge = (onShelf.edge * (1 - part) * own) / (Math.sign(onShelf.across) * Math.max(2, Math.abs(onShelf.across)))
  return {
    // Without the page, as the label with it would show above a book that lies on the shelf.
    look: { bookmark, width: own },
    place: {
      left: 0,
      transform:
        `translate3d(${mix(1, left)}px, ${lower}px, ${mix(onShelf.offset * scale, depth)}px) ` +
        `matrix3d(${x}, ${y}, ${z}, 0, 0, ${high}, 0, 0, ${-z}, 0, ${x}, 0, 0, 0, 0, 1)`,
      transformOrigin: '0 100%',
      transition: 'none',
      filter: markEdgeFilter(edge, (edge * onShelf.up) / onShelf.width),
      '--deeper': `${deeper}px`,
      '--cut': `polygon(0 0, 100% 0, 100% calc(100% - ${deeper - back}px), 0 calc(100% - ${deeper - front}px))`,
    },
  }
})
/** How far it has to be pulled out until the cover hides nothing of it, as the book may be seen from below. */
const covered = computed(() => {
  const [x, y, z, w] = placing.rotation
  const up = { x: -2 * (x * y - z * w), y: -(1 - 2 * (x * x + z * z)) }
  /** Where the front of the book points to. */
  const front = { x: 2 * (x * z + y * w), y: 2 * (y * z - x * w), z: 1 - 2 * (x * x + y * y) }
  const depth = bookmarkDepth(inBook(page === undefined ? book : { ...book, page })?.at ?? 0, thickness.value)
  const way = front.z > 0 ? depth : depth - thickness.value
  return Math.max(0, ((front.x * up.x + front.y * up.y) * way) / Math.max(0.05, up.x ** 2 + up.y ** 2))
})

/** Only for the flat spine, as the browser works out the style of everything below an element whose variables change. */
const onShelf = computed(() => ({
  '--curve': 1 - out,
  '--brightness': 1 + (brightness - 1) * (1 - out),
  '--opacity': 1 + (opacity - 1) * (1 - out),
}))

// At first, the front looks exactly like the picture in the list, which then fades. So nothing changes at once when the
// book sets off, neither the light on the cover nor its shadow or a plain cover's title.
const copy = useTemplateRef('copy')
const fadingAt = (arrived: number) => Math.max(0, 1 - arrived / 0.4)
const fading = computed(() => (tile ? fadingAt(arrived) : 0))
/** Again for the way back, as the picture may only have been loaded after the book was taken out. */
function copyTile() {
  if (!tile || !fading.value) return
  const picture = tile.cloneNode(true) as HTMLElement
  picture.querySelectorAll('img').forEach((image) => (image.decoding = 'sync'))
  copy.value?.replaceChildren(picture)
}
onMounted(copyTile)
watch(() => fading.value > 0, copyTile, { flush: 'post' })
const tileSize = () => ({ width: tile?.offsetWidth ?? 0, height: tile?.offsetHeight ?? 0 })
/** Both show the same picture. The copy shows more of it on the way too, so that they always lie on each other. */
function isSamePicture() {
  const { naturalWidth = 0, naturalHeight = 0 } = tile?.querySelector('img') ?? {}
  return picture && Math.abs((naturalWidth * layout.height) / (naturalHeight * layout.width) - 1) < 0.02
}
/** The shape of the copy at the start. */
function firstStretch() {
  const { width, height } = tileSize()
  const [across, along] = [width / layout.width, height / layout.height]
  const size = Math.max(across, along)
  return { x: across / size, y: along / size }
}
type Stretch = NonNullable<Placing['stretch']>
const copyScaleAt = (start: Stretch, { x, y }: Stretch) => `${start.x / x} ${start.y / y}`
const copyStyle = computed(() => {
  const { width, height } = tileSize()
  if (!width || !height) return
  const transform = `scale(${layout.width / width}, ${layout.height / height})`
  const style = { width: `${width}px`, height: `${height}px`, opacity: fading.value, transform }
  if (!isSamePicture() || !placing.stretch) return style
  const start = firstStretch()
  return {
    ...style,
    '--whole-width': `${100 / start.x}%`,
    '--whole-height': `${100 / start.y}%`,
    '--copy-scale': copyScaleAt(start, placing.stretch),
  }
})
/** While the front has another shape than the picture on it, the picture fills it and is not distorted. */
const fillingAt = ({ x, y }: Stretch) => `${1 / x} ${1 / y}`
const filling = computed(() => {
  const { x, y } = placing.stretch ?? { x: 1, y: 1 }
  return x === y ? undefined : { '--filling': fillingAt({ x, y }) }
})
/** The spine is round and would stand out beside the front from the start. So it only gets round on the way. */
const spineAt = (arrived: number) => ({
  transform: `rotateY(-90deg) translateZ(${layout.width / 2}px) scaleZ(${Math.max(0.001, arrived)})`,
})
const spineTransform = computed(() => (arrived < 1 && tile ? spineAt(arrived) : undefined))
/** The strips of the spine lie on each other by the same width on all of its way, as they would be drawn anew otherwise. */
const lap = computed(() => 1.5 / (tile && arrived < 1 ? layout.closedSize : placing.size) / detail)

const whole = useTemplateRef('whole')
const spine = useTemplateRef('spine')
/** Everything that changes on the way from a list. */
function moving(way: Flight[]): Moving[] {
  const start = firstStretch()
  const part = (elements: Iterable<Element>, look: (flight: Flight & { stretch: Stretch }) => Keyframe) =>
    [...elements].map((element) => ({
      element,
      frames: way.map((flight) => look({ ...flight, stretch: flight.stretch ?? { x: 1, y: 1 } })),
    }))
  return [
    ...part([whole.value!], (flight) => ({ transform: placingToCss(flight, viewDistance) })),
    ...part([spine.value!.$el], ({ arrived }) => spineAt(arrived)),
    ...part([copy.value!], ({ arrived }) => ({ opacity: fadingAt(arrived) })),
    ...part(isSamePicture() ? copy.value!.querySelectorAll('img') : [], ({ stretch }) => ({ scale: copyScaleAt(start, stretch) })),
    ...part(front.value!.querySelectorAll(':scope > .drawn > img'), ({ stretch }) => ({ scale: fillingAt(stretch) })),
  ]
}
defineExpose({ front, moving })

// "zoom" enlarges every length, also these. A transform alone would not do, as browsers draw what is turned in 3D
// with few details and then stretch it.
const place = computed(() => {
  const shown = placingAt(placing, closeUp)
  const { x, y, size } = shown
  return {
    zoom: detail,
    transform: placingToCss({ ...shown, x: x / detail, y: y / detail, size: size / detail }),
  }
})
</script>

<template>
  <div
    ref="whole"
    class="book"
    :class="{ glowing, sealed, pulling: out < 1, gliding: tile && arrived < 1, 'with-front': out > 0.2, 'with-back': out > 0.4, 'with-edges': out > 0.6 }"
    :style="{
      '--thickness': `${thickness}px`,
      '--bulge': `${bulgeOf(thickness)}px`,
      '--detail': detail,
      '--spine': spineColor,
      '--back': colors.ground,
      ...place,
    }"
    @click="emit('open')"
  >
    <div
      ref="front"
      class="side front"
      :style="filling"
      v-bind="button"
      @keydown.enter.prevent="!$event.repeat && emit('open')"
      @keydown.space.prevent="!$event.repeat && emit('open')"
    >
      <BookFront class="drawn" v-bind="{ book, picture, loading, shape, glowing }" :spine="width / book.height" />
      <div v-if="tile" v-show="fading" ref="copy" class="copy" :style="copyStyle" />
    </div>
    <RoundSpine
      ref="spine"
      class="spine"
      :style="spineTransform"
      v-bind="{ book, width, scale, glowing }"
      :flat="out < 1"
      :look="onShelf"
      :ready="out > 0.8"
      :lap="lap"
    />
    <div class="side back" :style="{ '--drawing': drawing, '--book': colors.ground, '--on-book': colors.ink }">
      <ReadingTint v-if="glowing" :title="book.title" side="back" :shape="shape" :before="-shape" />
      <div v-if="summary" class="drawn">
        <BookBack
          :title="book.title"
          v-bind="summary"
          :layout="layout"
          :labelled="Boolean(drawing)"
          :font="fontOf(book.cover)"
          @reached="emit('showBack')"
        />
      </div>
    </div>
    <div class="side inside-front" />
    <div class="side inside-back" />
    <BookmarkTab
      v-if="mark"
      v-bind="mark.look"
      :style="mark.place"
      :pullable="Boolean(pullable)"
      :covered="covered"
      @open="emit('bookmark')"
    />
    <div class="side edge right"><i /></div>
    <div class="side edge top" :style="outline"><i :style="pages" /></div>
    <div class="side edge bottom" :style="outline"><i :style="pages" /></div>
  </div>
</template>

<style scoped>
.book {
  --half: calc(var(--thickness) / 2);
  /* Darkens the inside of the cover, and its rim around the pages. */
  --darker: linear-gradient(
    color-mix(in srgb, var(--color-background) 30%, transparent),
    color-mix(in srgb, var(--color-background) 30%, transparent)
  );

  position: absolute;
  /* Its middle stays where it is, however large it is drawn. */
  top: calc(var(--y) / var(--detail) - var(--height) / 2);
  left: calc(var(--x) / var(--detail) - var(--width) / 2);
  width: var(--width);
  height: var(--height);
  cursor: grab;
  transform-style: preserve-3d;
}

/* As purple as ReadingTint, also on the thin parts of the cover. */
.glowing {
  --darker:
    linear-gradient(color-mix(in srgb, var(--color-background) 15%, transparent) 0 100%),
    linear-gradient(var(--color-reading) 0 100%);
}

.side,
.spine {
  position: absolute;
}

.side {
  backface-visibility: hidden;
}

/* Everything with a text. It is laid out as without zooming and only then enlarged, which stays just as sharp.
   Browsers round the places of the letters for every size, so a text of another size would jump. */
.drawn {
  position: absolute;
  top: 0;
  left: 0;
  width: var(--width);
  height: var(--height);
  transform: scale(var(--detail));
  transform-origin: 0 0;
  zoom: calc(1 / var(--detail));
}

/* Only the spine can be seen. The browser already draws the other sides, but one after another, as the book would
   stop for a moment if all of them had to be drawn when it starts to turn. */
.pulling .side {
  opacity: 0.001;
  visibility: hidden;
}

.with-front .side:is(.front, .inside-front),
.with-back .side:is(.back, .inside-back),
.with-edges .edge {
  visibility: visible;
}

.spine {
  left: calc((var(--width) - var(--thickness)) / 2);
  transform: rotateY(-90deg) translateZ(calc(var(--width) / 2));
}

/* Browsers only draw what faces the user. The strips would be drawn one after another as they come into view, and the
   book would stop for a moment each time. Their back is always behind the front, so nobody sees it. */
.gliding .spine :deep(.strip:not(.inside)) {
  backface-visibility: visible;
}

.spine :deep(.whole) {
  filter: brightness(var(--brightness));
  opacity: var(--opacity);
}

/* The color of a cover that is only found now. */
.sealed .back,
.sealed .spine :deep(.spine) {
  transition: background-color 0.4s;
}

.copy {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
  transform-origin: 0 0;
}

.copy :deep(img) {
  top: 50%;
  left: 50%;
  width: var(--whole-width, 100%);
  height: var(--whole-height, 100%);
  scale: var(--copy-scale, none);
  translate: -50% -50%;
}

.side.front {
  border-radius: 0 4px 4px 0;
  inset: 0;
  outline: none;
  transform: translateZ(var(--half));
}

.back {
  border-radius: 4px 0 0 4px;
  background:
    linear-gradient(
      270deg,
      color-mix(in srgb, var(--color-shadow) 28%, transparent),
      color-mix(in srgb, var(--color-text) 16%, transparent) 2.5%,
      color-mix(in srgb, var(--color-shadow) 18%, transparent) 5%,
      transparent 8%
    ),
    var(--drawing, none) 0 0 / 100% 100%,
    var(--book);
  inset: 0;
  transform: rotateY(180deg) translateZ(var(--half));
}

.side.front:focus-visible,
.front:focus-visible ~ .back {
  outline: 3px solid var(--color-accent);
  outline-offset: 2px;
}

.inside-front,
.inside-back {
  inset: 0;
}

.inside-front {
  background: var(--darker), var(--book);
  transform: translateZ(calc(var(--half) - 1px)) rotateY(180deg);
}

.inside-back {
  background: var(--darker), var(--back);
  transform: translateZ(calc(1px - var(--half)));
}

/* The rim of the cover, and the pages inside it. The rim is only along the front, the back and the spine: at
   the other corners, paper meets paper. All surfaces end exactly where the others end and never cut through
   them, because browsers draw thin wrong lines where two surfaces cross. */
.edge {
  /* From the front to the back. */
  background:
    var(--darker),
    linear-gradient(var(--to-back), var(--book) 4px, var(--spine) 4px calc(100% - 4px), var(--back) calc(100% - 4px));
}

i {
  --shade: hsl(from var(--color-oak-dark) h 67% 9% / 0.5);

  position: absolute;
  background:
    linear-gradient(var(--across), var(--shade), transparent 7px calc(100% - 7px), var(--shade)),
    repeating-linear-gradient(var(--across), var(--color-paper) 0 2px, var(--color-paper-edge) 2px 3px);
  inset: 4px 0 4px 4px;
}

.right {
  --across: 90deg;
  --to-back: 90deg;

  top: 0;
  left: calc((var(--width) - var(--thickness)) / 2 + 1px);
  width: calc(var(--thickness) - 2px);
  height: 100%;
  transform: rotateY(90deg) translateZ(calc(var(--width) / 2));
  transform-style: preserve-3d;
}

/* More paper right behind it. At some angles, a thin line of what is inside shows between two sides, which would
   have the color of the cover otherwise. */
.right::before {
  position: absolute;
  background: var(--color-paper);
  content: '';
  inset: 0.5px 4px;
  transform: translateZ(-1px);
}

/* This side is 1px narrower at the front and back, so its pages start at the same place as those above. */
.right i {
  inset: 0 3px;
}

.top,
.bottom {
  --across: 0deg;
  --to-back: 0deg;

  top: calc((var(--height) - var(--thickness)) / 2);
  left: calc(-1 * var(--bulge));
  width: calc(100% + var(--bulge));
  height: var(--thickness);
  transform: rotateX(90deg) translateZ(calc(var(--height) / 2));
}

.bottom {
  --to-back: 180deg;

  transform: rotateX(-90deg) translateZ(calc(var(--height) / 2));
}
</style>
