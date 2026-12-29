<script setup lang="ts">
// A book at its place on the shelf. When its pose changes, it moves there and tips over like a real one.
import { computed, onUnmounted, ref, shallowRef, watch } from 'vue'
import type { Pose } from '../../../shared/shelf.ts'
import { isSamePose } from '../arrange/geometry.ts'
import { gap } from '../arrange/space.ts'
import { loanText } from '../borrowing.ts'
import { isCalm } from '../device.ts'
import type { Standing } from '../standing.ts'
import { tipping, tippingTime } from '../tipping.ts'
import BookSpine from './BookSpine.vue'

const { item, pose, held } = defineProps<{
  item: Standing
  pose: Pose
  /** In the user's hand, so it follows at once. */
  held: boolean
}>()

const seen = shallowRef(pose)
const isTipping = ref(false)
let frame = 0

watch(
  () => pose,
  (to, before) => {
    if (isSamePose(to, before)) return
    cancelAnimationFrame(frame)
    const from = seen.value
    isTipping.value = !held && Math.abs(from.angle - to.angle) >= 1 && !isCalm()
    if (!isTipping.value) return (seen.value = to)

    const poseAt = tipping(item, from, to)
    const time = tippingTime(from, to)
    const start = performance.now()
    const step = (now: number) => {
      const part = Math.min(1, Math.max(0, (now - start) / time))
      // It gets faster while it falls.
      seen.value = poseAt(part * part)
      if (part < 1) frame = requestAnimationFrame(step)
      else isTipping.value = false
    }
    frame = requestAnimationFrame(step)
  },
)
onUnmounted(() => cancelAnimationFrame(frame))

const label = computed(() => {
  const { author, reading, loan } = item.book
  return [` by ${author}`, reading === 'now' && 'Currently reading', loan && loanText(loan)].filter(Boolean).join('. ')
})

const style = computed(() => {
  const { x, y, angle } = seen.value
  const radians = (angle * Math.PI) / 180
  // Half of the gap on both sides, so that the mouse is always over one of the books in a row.
  const width = item.width + gap
  return {
    left: `${-width / 2}px`,
    top: `${-item.height / 2}px`,
    width: `${width}px`,
    padding: `0 ${gap / 2}px`,
    translate: `${x}px ${y}px`,
    rotate: `${angle}deg`,
    '--down-x': Math.sin(radians),
    '--down-y': Math.cos(radians),
  }
})
</script>

<template>
  <li
    :class="{ held, tipping: isTipping, lent: item.book.loan?.kind === 'lent', reading: item.book.reading === 'now' }"
    :style="style"
  >
    <button type="button">
      <BookSpine :book="item.book" :width="item.width" />
      <span class="hidden">{{ label }}</span>
    </button>
  </li>
</template>

<style scoped>
/*
 * How bright a book is, how much of a lent one can be seen, and how dark one is that a search has not found. A
 * transition of a filter or an opacity itself would put the book on a layer of its own, where a browser draws the
 * letters a bit differently, as if they moved. The same goes for a filter on them. So these numbers change instead.
 */
@property --gain {
  syntax: '<number>';
  inherits: true;
  initial-value: 1;
}

@property --shown {
  syntax: '<number>';
  inherits: true;
  initial-value: 1;
}

@property --dimmed {
  syntax: '<number>';
  inherits: true;
  initial-value: 0;
}

li {
  position: absolute;
}

button {
  display: block;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  cursor: inherit;
  outline: none;
  text-align: inherit;
}

.lit,
.found {
  --gain: 1.16;
}

.spine {
  position: relative;
}

/* As in BookSpine: less to do with each step of the zoom. */
.hidden,
.spine :deep(.hidden) {
  overflow: clip;
}

/*
 * The same spine again, but brighter. It is below the title, which gets brighter by its color. This and the shade below
 * are only there while they can be seen, as they are work with each step of the zoom, even when they are transparent.
 */
.spine::before {
  display: none;
  position: absolute;
  background: inherit;
  content: '';
  filter: brightness(1.16);
  inset: 0;
  opacity: calc((var(--gain) - 1) / 0.16);
}

/* Darkens a book, but not its frame. */
.spine::after {
  display: none;
  position: absolute;
  background: var(--color-shadow);
  content: '';
  inset: 0;
  opacity: var(--dimmed);
}

:is(.lit, .found, .held) .spine::before,
.missed:not(.held) .spine::after {
  display: block;
}

.missed:not(.held) {
  --dimmed: 0.7;
}

/* It keeps its place while somebody else has it. */
.lent {
  --shown: 0.34;
}

/* With `opacity`, a browser would draw these letters differently as soon as any other book gets brighter. */
.lent .spine {
  filter: opacity(var(--shown));
}

.lent:is(.lit, .found, .picked) {
  --shown: 0.6;
}

.lent.held {
  --shown: 1;
}

/* The glow of a book that somebody is reading, also on the books next to it. It never moves and only consists of
   shadows, as the shelf is drawn again with every step of the zoom. OpenBook goes on with the same one. */
.reading {
  /* Its own shadow would make the glow darker. */
  --depth: 0px;
  --blur: 0px;

  z-index: 1;
}

.reading button {
  position: relative;
}

.reading button::before {
  position: absolute;
  border-radius: 3px;
  box-shadow:
    0 0 16px 8px color-mix(in srgb, var(--color-accent) 80%, transparent),
    0 0 4px 5px var(--color-accent);
  content: '';
  /* It starts below the edges of the book, as its ends are curved. */
  inset: 3px;
  opacity: calc(var(--shown) * (1 - var(--dimmed)));
  pointer-events: none;
}

/* The frame of a new book is as thick as the one of a picked book, which also has a handle. */
.new {
  z-index: 1;
}

.new .spine {
  outline: calc(2.5px / var(--scale, 1)) solid var(--color-accent);
  outline-offset: calc(2px / var(--scale, 1));
}

/* The books are much smaller on phones. */
@media (max-width: 759px), (max-height: 500px) {
  .new .spine {
    outline-width: calc(1.25px / var(--scale, 1));
    outline-offset: calc(1px / var(--scale, 1));
  }
}

/* The frame of a new book would look like a match. */
.missed.new:not(.picked) button:not(:focus-visible) .spine {
  outline-color: color-mix(in srgb, var(--color-accent) 30%, var(--color-shadow));
}

.picked {
  z-index: 3;
}

.taken {
  visibility: hidden;
}

.picked .spine,
button:focus-visible .spine {
  outline: calc(2.5px / var(--scale, 1)) solid var(--color-accent);
  outline-offset: calc(2px / var(--scale, 1));
}

.held {
  --depth: 16px;
  --blur: 22px;
  --gain: 1.1;

  z-index: 5;
}

/* Carried around, while the dashed outline shows where it will land. */
.carried {
  scale: 1.04;
}

.carried .spine {
  outline: none;
}

@media (prefers-reduced-motion: no-preference) {
  li {
    --brightening: --gain 0.16s, --shown 0.16s, --dimmed 0.16s;

    transition:
      translate 0.2s cubic-bezier(0.2, 0.8, 0.3, 1),
      rotate 0.2s cubic-bezier(0.2, 0.8, 0.3, 1),
      scale 0.2s cubic-bezier(0.2, 0.8, 0.3, 1),
      var(--brightening);
  }

  .held,
  .tipping {
    transition: var(--brightening);
  }

  /* Until the brightness has changed back. */
  .spine::before,
  .spine::after {
    transition: display 0.16s allow-discrete;
  }

  .new button {
    animation: arrive 0.4s ease-out;
  }
}

@keyframes arrive {
  from {
    opacity: 0;
    translate: 0 -24px;
  }
}
</style>
