<script setup lang="ts">
// The rounded spine of the 3D book. It is as wide as the book is thick, and bulges out towards its front.
// The elements around it need transform-style: preserve-3d.
import { computed, type StyleValue } from 'vue'
import { colorsOf } from '../covers.ts'
import { bulgeOf, spineStrips } from '../opening/spineArc.ts'
import BookSpine from './BookSpine.vue'

const { book, width, scale, glowing, lap = 1 } = defineProps<{
  book: InstanceType<typeof BookSpine>['book']
  /** The first two are those on the shelf, and `scale` is how much bigger it is here. */
  width: number
  scale: number
  /** Its owner is reading it. */
  glowing?: boolean
  /** As on the shelf. Seen straight from the front, both look the same, so nothing jumps when this changes. */
  flat?: boolean
  /** Of the flat one. */
  look?: StyleValue
  /** The rounded one is already drawn below the flat one, but can't be seen. */
  ready?: boolean
  /** By how many pixels the strips lie on each other, so that no gap can be seen between them. */
  lap?: number
}>()

const thickness = computed(() => width * scale)
/** On an own cover, the spine has its own color. */
const color = computed(() => colorsOf(book, 'spine').ground)
const strips = computed(() =>
  spineStrips(thickness.value).map((strip, i) => ({
    ...strip,
    // The next strip covers the end. A CSS variable for this would be slower, as it changes with every step of the
    // flight: the browser would work out the style of everything on the strips again.
    outside: `${strip.width + (i < 10 ? lap : 0)}px`,
    inside: `${strip.length + (i > 0 ? lap : 0)}px`,
    end: `translate3d(${strip.x + strip.width}px, 0, ${strip.z - strip.length * Math.sin((strip.angle * Math.PI) / 180)}px)`,
  })),
)
</script>

<template>
  <div class="round" :style="{ width: `${thickness}px` }" aria-hidden="true">
    <div v-show="flat" class="whole" :style="[look, { transform: `translateZ(${bulgeOf(thickness)}px)` }]">
      <BookSpine v-bind="{ book, width, scale, glowing }" flat style="height: 100%" />
    </div>
    <div v-show="!flat || ready" class="bent" :class="{ waiting: flat }">
      <template v-for="strip in strips" :key="strip.x">
        <div
          class="strip"
          :style="{
            width: strip.outside,
            '--from': `${strip.x}px`,
            '--part': strip.outside,
            transform: `translate3d(${strip.x}px, 0, ${strip.z}px) rotateY(${strip.angle}deg) scaleX(${strip.length / strip.width})`,
          }"
        >
          <BookSpine
            v-bind="{ book, width, scale, glowing }"
            class="part"
            :style="{ transform: `scale(var(--detail, 1)) translateX(${-strip.x}px)` }"
          />
        </div>
        <div
          class="strip inside"
          :style="{ '--book': color, width: strip.inside, transform: `${strip.end} rotateY(${strip.angle + 180}deg)` }"
        />
      </template>
    </div>
  </div>
</template>

<style scoped>
.round,
.bent {
  height: 100%;
  transform-style: preserve-3d;
}

.bent {
  --curve: 0;

  position: absolute;
  inset: 0;
}

.whole,
.strip {
  position: absolute;
  top: 0;
  left: 0;
  height: 100%;
  backface-visibility: hidden;
}

.strip {
  overflow: hidden;
  transform-origin: 0 0;
}

.waiting .strip {
  opacity: 0.001;
}

/* It throws no shadow, as it is not on the shelf. */
.spine {
  box-shadow: none;
}

/* Laid out as without zooming, see ClosedBook. */
.part {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
  zoom: calc(1 / var(--detail, 1));
}

.inside {
  background:
    linear-gradient(
      color-mix(in srgb, var(--color-background) 45%, transparent),
      color-mix(in srgb, var(--color-background) 45%, transparent)
    ),
    var(--book);
}
</style>
