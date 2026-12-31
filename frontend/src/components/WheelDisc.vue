<script setup lang="ts">
import { onMounted, useTemplateRef } from 'vue'
import { exclusive, type Prize } from '../../../shared/wheel.ts'
import { formatCoins } from '../coins.ts'
import { fields, outline, placeAt, startAngle, type Field } from '../wheel/fields.ts'
import CoinIcon from './CoinIcon.vue'

defineProps<{
  /** The field that lights up. The others get darker. */
  won?: Prize
}>()

const disc = useTemplateRef('disc')
const glow = useTemplateRef('glow')

const golden = fields.find(({ prize }) => prize.tier === 'jackpot')!
const shimmering = fields.find(({ prize }) => prize.id === exclusive)!
const middleOf = ({ start, end }: Field) => (start + end) / 2
const rim = placeAt(92, middleOf(golden))
/** The gradients of the golden field run from the middle of the wheel to its rim. */
const along = { gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: rim.x, y2: rim.y }
const holo = placeAt(92, middleOf(shimmering))
const acrossHolo = { gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: holo.x, y2: holo.y }
const frame = placeAt(56, middleOf(golden))

const colors = {
  none: 'var(--color-background)',
  common: 'var(--color-wheel-dark)',
  rare: 'var(--color-wheel-deep)',
  epic: 'var(--color-accent)',
  jackpot: 'url(#wheel-gold)',
  exclusive: 'url(#wheel-holo)',
}
const colorOf = ({ tier, respins }: Prize) => (respins ? 'var(--color-wheel-bright)' : colors[tier])

function nameOf({ id, coins, respins }: Prize) {
  if (id === exclusive) return 'Exclusive'
  if (coins) return formatCoins(coins)
  return respins ? `${respins} Respins` : 'Nothing'
}

/** SVG has no gradient that runs around in a circle, so this one is painted once as a picture, which then turns. */
function paintFrame(): string | undefined {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context) return
  canvas.width = canvas.height = 256
  const gradient = context.createConicGradient(-Math.PI / 2, 128, 128)
  const style = getComputedStyle(document.documentElement)
  const [deep, gold, shine] = ['deep', '', 'shine'].map((name) =>
    style.getPropertyValue(`--color-gold${name && `-${name}`}`),
  ) as [string, string, string]
  const half = [[0, deep], [0.18, gold], [0.25, shine], [0.32, gold]] as const
  for (const [at, color] of half) {
    gradient.addColorStop(at, color)
    gradient.addColorStop(at + 0.5, color)
  }
  gradient.addColorStop(1, deep)
  context.fillStyle = gradient
  context.fillRect(0, 0, 256, 256)
  return canvas.toDataURL()
}
const framePicture = paintFrame()

/** Not a prop, as it changes with every picture while the wheel turns. */
function turnTo(angle: number) {
  for (const part of [disc.value!, glow.value!]) part.style.transform = `rotate(${angle.toFixed(3)}deg)`
}
onMounted(() => turnTo(startAngle))
defineExpose({ turnTo })
</script>

<template>
  <svg
    ref="disc"
    class="disc"
    :class="{ sad: won?.tier === 'none' }"
    viewBox="-100 -100 200 200"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="wheel-gold" v-bind="along">
        <stop offset="0.2" class="deep" />
        <stop offset="0.4" class="gold" />
        <stop offset="0.6" class="bright" />
        <stop offset="0.8" class="gold" />
        <stop offset="1" class="deep" />
      </linearGradient>
      <linearGradient id="wheel-light" v-bind="along">
        <stop offset="0.3" class="shine" stop-opacity="0" />
        <stop offset="0.44" class="shine" stop-opacity="0.85" />
        <stop offset="0.5" class="shine" />
        <stop offset="0.56" class="shine" stop-opacity="0.85" />
        <stop offset="0.7" class="shine" stop-opacity="0" />
      </linearGradient>
      <linearGradient id="wheel-holo" v-bind="acrossHolo">
        <stop offset="0.1" class="holo-violet" />
        <stop offset="0.35" class="holo-pink" />
        <stop offset="0.55" class="holo-lilac" />
        <stop offset="0.75" class="holo-ice" />
        <stop offset="1" class="holo-pink" />
      </linearGradient>
      <linearGradient id="wheel-shimmer" v-bind="acrossHolo">
        <stop offset="0.3" class="shine" stop-opacity="0" />
        <stop offset="0.5" class="shine" stop-opacity="0.9" />
        <stop offset="0.7" class="shine" stop-opacity="0" />
      </linearGradient>
      <clipPath id="wheel-holo-field"><path :d="outline(shimmering)" /></clipPath>
      <radialGradient id="wheel-shade">
        <stop offset="0" class="white" stop-opacity="0.16" />
        <stop offset="0.45" class="white" stop-opacity="0" />
        <stop offset="0.85" class="black" stop-opacity="0.12" />
        <stop offset="1" class="black" stop-opacity="0.4" />
      </radialGradient>
      <clipPath id="wheel-golden-field"><path :d="outline(golden)" /></clipPath>
    </defs>
    <g v-for="field in fields" :key="field.prize.id" class="field" :class="{ dim: won && won !== field.prize }">
      <path class="area" :d="outline(field)" :fill="colorOf(field.prize)" />
      <!-- A golden light that goes around, and a white one that runs from the middle to the rim. -->
      <template v-if="field === golden">
        <g clip-path="url(#wheel-golden-field)">
          <image
            :href="framePicture"
            class="around"
            :x="frame.x - 60"
            :y="frame.y - 60"
            width="120"
            height="120"
            preserveAspectRatio="none"
          />
        </g>
        <g clip-path="url(#wheel-golden-field)" class="light">
          <rect
            :style="{ '--x': `${0.7 * rim.x}px`, '--y': `${0.7 * rim.y}px` }"
            x="-170"
            y="-170"
            width="340"
            height="340"
            fill="url(#wheel-light)"
          />
        </g>
      </template>
      <g v-if="field === shimmering" clip-path="url(#wheel-holo-field)" class="light">
        <rect
          :style="{ '--x': `${0.7 * holo.x}px`, '--y': `${0.7 * holo.y}px` }"
          x="-170"
          y="-170"
          width="340"
          height="340"
          fill="url(#wheel-shimmer)"
        />
      </g>
      <!-- Runs along the middle of the field, from the inside to the outside. -->
      <g :transform="`rotate(${middleOf(field) - 90})`" :class="field.prize.tier">
        <text :x="field.prize.coins ? 74 : 86" text-anchor="end" dominant-baseline="central" font-size="8.2">
          {{ nameOf(field.prize) }}
        </text>
        <CoinIcon v-if="field.prize.coins" class="coin" x="76" y="-5.5" width="11" height="11" />
      </g>
    </g>
    <circle r="92" fill="url(#wheel-shade)" class="shade" />
    <circle
      v-for="field in fields"
      :key="field.prize.id"
      class="peg"
      :cx="placeAt(90, field.start).x"
      :cy="placeAt(90, field.start).y"
      r="2.1"
    />
  </svg>
  <!-- A layer of its own, so that the pulse doesn't paint the whole wheel again and again. -->
  <svg
    ref="glow"
    class="glow"
    :class="{ on: won, sad: won?.tier === 'none' }"
    viewBox="-100 -100 200 200"
    aria-hidden="true"
  >
    <path v-if="won" :d="outline(fields.find(({ prize }) => prize === won)!)" />
  </svg>
</template>

<style scoped>
.disc,
.glow {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
  will-change: transform;
}

/* The empty corners of the square turn with the wheel and don't belong to it. */
.disc > * {
  pointer-events: visiblePainted;
}

.disc.sad {
  filter: grayscale(0.8) brightness(0.65);
}

.deep {
  stop-color: var(--color-gold-deep);
}

.gold {
  stop-color: var(--color-gold);
}

.bright {
  stop-color: var(--color-gold-bright);
}

.shine {
  stop-color: var(--color-gold-shine);
}

.holo-violet {
  stop-color: var(--color-holo-violet);
}

.holo-pink {
  stop-color: var(--color-holo-pink);
}

.holo-lilac {
  stop-color: var(--color-holo-lilac);
}

.holo-ice {
  stop-color: var(--color-holo-ice);
}

.white {
  stop-color: var(--color-text);
}

.black {
  stop-color: var(--color-shadow);
}

.area {
  stroke: color-mix(in srgb, var(--color-shadow) 45%, transparent);
  stroke-width: 0.7;
}

.dim {
  filter: saturate(0.4);
  opacity: 0.35;
}

.around {
  transform-box: fill-box;
  transform-origin: 50% 50%;
}

.light {
  mix-blend-mode: screen;
}

.light rect {
  transform: translate(calc(-1 * var(--x)), calc(-1 * var(--y)));
}

text {
  fill: var(--color-text);
  font-weight: 800;
  paint-order: stroke;
  stroke: color-mix(in srgb, var(--color-shadow) 40%, transparent);
  stroke-width: 1.4px;
}

/* Its field is the narrowest one, so its letters are a bit smaller. */
.exclusive text {
  font-size: 7.4px;
}

/* Dark letters on the bright fields. */
:is(.epic, .exclusive) text {
  fill: var(--color-on-accent);
  stroke: none;
}

.jackpot text {
  fill: var(--color-shadow);
  stroke: none;
}

.disc > .shade {
  pointer-events: none;
}

.peg {
  fill: var(--color-accent);
  stroke: var(--color-wheel-edge);
  stroke-width: 0.8;
}

.glow {
  mix-blend-mode: screen;
  opacity: 0;
}

.glow.on {
  opacity: 0.7;
}

.glow.sad {
  filter: grayscale(1);
}

.glow path {
  fill: color-mix(in srgb, var(--win-color) 20%, transparent);
  filter: drop-shadow(0 0 6px var(--win-color));
  stroke: var(--win-color);
  stroke-linejoin: round;
  stroke-width: 2.5;
}

@media (prefers-reduced-motion: no-preference) {
  .disc {
    transition: filter 0.8s ease;
  }

  .field {
    transition:
      opacity 0.4s ease,
      filter 0.4s ease;
  }

  .around {
    animation: turn 2.4s linear infinite;
  }

  .light rect {
    animation: run 1.5s infinite;
  }

  .glow.on {
    animation: pulse 0.8s ease-in-out infinite alternate;
  }
}

@keyframes turn {
  to {
    transform: rotate(360deg);
  }
}

@keyframes run {
  from {
    animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1);
  }
  65%,
  100% {
    transform: translate(var(--x), var(--y));
  }
}

@keyframes pulse {
  from {
    opacity: 0.3;
  }
  to {
    opacity: 0.9;
  }
}
</style>
