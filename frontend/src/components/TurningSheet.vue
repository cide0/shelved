<script setup lang="ts">
// A page or the cover while it turns, with something on both sides. It goes into the 3D book.
import { computed } from 'vue'
import { coverLift } from '../opening/layout.ts'
import { coverStrip, pageStrips } from '../opening/sheet.ts'

const { width, part, stiff, single } = defineProps<{
  width: number
  /** How far it has turned, from 0 to 1. */
  part: number
  /** The cover does not bend. */
  stiff?: boolean
  /** Without a left side, the sheet fades away there. */
  single: boolean
}>()

const strips = computed(() => (stiff ? [coverStrip(part)] : pageStrips(width, part)))
/** Strips are a little wider than their share, so that nothing shows between them. */
const overlap = computed(() => (stiff ? 0 : 1.6))
const stripWidth = computed(() => width / strips.value.length)
const opacity = computed(() => (single ? Math.min(1, (1 - part) / 0.3) : 1))
</script>

<template>
  <!-- It shows what is in the book anyway, for less than a second. -->
  <div class="sheet" :class="{ stiff }" :style="{ '--lift': `${coverLift}px` }" aria-hidden="true" inert>
    <div
      v-for="({ x, z, angle, shade: [left, right] }, i) in strips"
      :key="i"
      class="strip"
      :style="{
        width: `${stripWidth}px`,
        transform: `translate3d(${x}px, 0, ${z}px) rotateY(${angle}deg)`,
        '--overlap': `${overlap}px`,
      }"
    >
      <div class="side" :style="{ opacity }">
        <div class="content" :style="{ left: `${-i * stripWidth}px` }"><slot name="front" /></div>
        <i v-if="!stiff" class="shade" :style="{ '--from': left * 0.3, '--to': right * 0.3 }" />
      </div>
      <div class="side back" :style="{ opacity }">
        <div class="content" :style="{ left: `${stiff ? 0 : (i + 1) * stripWidth - width + overlap}px` }">
          <slot name="back" />
        </div>
        <i v-if="!stiff" class="shade" :style="{ '--from': right * 0.18, '--to': left * 0.18 }" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.sheet {
  position: absolute;
  inset: 0;
  pointer-events: none;
  transform: translateZ(var(--lift));
  transform-style: preserve-3d;
}

.strip {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  transform-origin: 0 50%;
  transform-style: preserve-3d;
}

.side {
  position: absolute;
  top: 0;
  left: 0;
  overflow: hidden;
  width: calc(100% + var(--overlap));
  height: 100%;
  backface-visibility: hidden;
}

.back {
  transform: rotateY(180deg);
}

.content {
  position: absolute;
  top: 0;
  width: var(--width);
  height: 100%;
}

/* Not a pseudo-element, as its variables would have to be on the side then. With every step of the turning, the browser
   would work out the style of the whole page on it again. */
.shade {
  position: absolute;
  background: linear-gradient(
    90deg,
    hsl(from var(--color-oak-dark) h 58% 7% / var(--from)),
    hsl(from var(--color-oak-dark) h 58% 7% / var(--to))
  );
  inset: 0;
}

.stiff .side {
  overflow: visible;
}

/* The cover is a little bigger than the pages. BookSpread says by how much. The front is enlarged and not laid out in
   another size, as its texts would jump when the closed book turns into this one. This has to be done here: inside of
   this element, browsers would round the places of the letters differently. */
.stiff .side:not(.back) {
  transform: scale(var(--cover-size));
  transform-origin: 0 50%;
}

.stiff .back::before {
  position: absolute;
  border-radius: 8px 0 0 8px;
  background: var(--book);
  content: '';
  inset: calc(var(--rim-y) * -1) 0 calc(var(--rim-y) * -1) calc(var(--rim-x) * -1);
}
</style>
