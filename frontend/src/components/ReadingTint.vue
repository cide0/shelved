<script setup lang="ts">
// The look of a book that its owner is reading: a smooth purple holo foil, as on a collector's card. Its colors flow as
// if somebody tilted the book a little, and turn with the 3D book, see foil.ts. It lies on one side of the book, as large
// as the element around it and with the same round corners. That element needs a position. If only a part of the side can
// be seen, `--from` and `--part` say where it starts and how wide it is, which is less to draw.
import { computed, onMounted, useTemplateRef, watch } from 'vue'
import { useFoil, type Side } from '../opening/foil.ts'
import { bands, drawFoil, light, styleOf } from '../opening/foilPicture.ts'

const { title, side, shape, before = 0, still, flat } = defineProps<{
  title: string
  side: Side
  /** Its width divided by its height. */
  shape: number
  /** How much of the book is to the left of this side, so that the bands run over all sides as over a single one. */
  before?: number
  /** It does not flow on the shelf, as browsers draw letters that are above something moving less sharply. */
  still?: boolean
  /** The spine that is there until the book is pulled out of the shelf, where nothing has moved. */
  flat?: boolean
}>()

/** Only on the 3D book. */
const foil = useFoil()
const flows = computed(() => (foil ? foil.flowsOn(side) : !still))

const canvas = useTemplateRef('canvas')
const moved = computed(() => {
  if (flows.value) return
  const { bands, light } = foil?.moved.value ?? { bands: 0, light: 0 }
  const part = flat ? foil!.out.value : 1
  return { bands: bands * part, light: light * part }
})
const draw = () => canvas.value && drawFoil(canvas.value, shape, before, moved.value)
onMounted(draw)
watch(moved, draw, { flush: 'post' })

/** All sides of a book show the same moment, also those that appear later. In a list, each book shows another one. */
function keepTime({ target }: AnimationEvent) {
  let sum = 0
  for (const letter of title) sum = (sum * 31 + letter.codePointAt(0)!) % 1009
  const start = foil ? foil.start : sum * -100
  for (const animation of (target as Element).getAnimations?.() ?? []) animation.startTime = start
}
</script>

<template>
  <span class="tint" aria-hidden="true">
    <canvas ref="canvas" />
    <span v-if="flows" class="foil" :class="{ listed: !foil }" :style="{ '--before': `${before * 100}cqh` }" @animationstart="keepTime">
      <span class="layer" :style="{ ...styleOf(bands), '--moved': foil?.moved.value.bands }" />
      <span class="layer" :style="{ ...styleOf(light), '--moved': foil?.moved.value.light }" />
    </span>
  </span>
</template>

<style scoped>
.tint {
  position: absolute;
  border-radius: inherit;
  container-type: size;
  inset: 0;
  pointer-events: none;
}

/* The film of color, and a thin line at the edge. */
.tint::before {
  position: absolute;
  border-radius: inherit;
  background: var(--color-holo-film);
  box-shadow: inset 0 0 0 max(0.5px, 0.2cqh) color-mix(in srgb, var(--color-holo-lilac) 50%, transparent);
  content: '';
  inset: 0;
}

canvas {
  position: absolute;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  inset: 0;
}

/* It cuts everything off at the edges of the book. */
.foil {
  position: absolute;
  overflow: clip;
  border-radius: inherit;
  inset: 0;
}

/* A browser does nothing for it where it can't be seen. On the 3D book, they are wrong about what can be seen. */
.listed {
  content-visibility: auto;
}

/* It is larger than the book, so that it is drawn once and then only moved. */
.layer {
  --sway: calc(var(--period) * 0.5);
  /* How much higher or lower a band is at the other edge. */
  --rise: calc(100cqw * abs(tan(var(--lean))));
  /* The highest place at which it still covers the book wherever it is, and then the next one with the right colors. */
  --highest: calc(var(--rise) * -1 - var(--sway) - var(--period));

  position: absolute;
  top: calc(var(--highest) - mod(var(--highest) - var(--before) * tan(var(--lean)), var(--period)));
  /* A little wider, so that their edges are never seen. */
  left: calc(var(--from, 0px) - 2px);
  width: calc(var(--part, 100%) + 4px);
  height: calc(100cqh + var(--rise) * 2 + var(--sway) * 2 + var(--period) * 2);
  transform: skewY(var(--lean));
  transform-origin: calc(2px - var(--from, 0px)) 0;
  translate: 0 mod(var(--moved, 0) * var(--period), var(--period));
}

/* Only what a browser can move without drawing it again. How long it takes is in foilPicture.ts. */
@media (prefers-reduced-motion: no-preference) {
  .layer {
    animation: flow 0s cubic-bezier(0.37, 0, 0.63, 1) infinite alternate;
  }
}

@keyframes flow {
  to {
    transform: translateY(calc(var(--period) * var(--way))) skewY(var(--lean));
  }
}
</style>
