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
  <li :class="{ held, tipping: isTipping, lent: item.book.loan?.kind === 'lent' }" :style="style">
    <button type="button">
      <BookSpine :book="item.book" :width="item.width" />
      <span class="hidden">{{ ` by ${item.book.author}${item.book.loan ? `. ${loanText(item.book.loan)}` : ''}` }}</span>
    </button>
  </li>
</template>

<style scoped>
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
  filter: brightness(1.16);
}

/* Darkens a book, but not its frame. */
.spine {
  position: relative;
}

.spine::after {
  position: absolute;
  background: var(--color-shadow);
  content: '';
  inset: 0;
  opacity: 0;
}

.missed:not(.held) .spine::after {
  opacity: 0.7;
}

/* It keeps its place while somebody else has it. */
.lent .spine {
  opacity: 0.34;
}

.lent:is(.lit, .found, .picked) .spine {
  opacity: 0.6;
}

.lent.held .spine {
  opacity: 1;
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

  z-index: 5;
  filter: brightness(1.1);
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
    transition:
      translate 0.2s cubic-bezier(0.2, 0.8, 0.3, 1),
      rotate 0.2s cubic-bezier(0.2, 0.8, 0.3, 1),
      scale 0.2s cubic-bezier(0.2, 0.8, 0.3, 1),
      filter 0.16s;
  }

  .held,
  .tipping {
    transition: filter 0.16s;
  }

  .spine,
  .spine::after {
    transition: opacity 0.16s;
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
