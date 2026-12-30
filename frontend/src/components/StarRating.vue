<script setup lang="ts">
// The rating of the user, from half a star to five. A click on the left half of a star gives half of it. For a finger a
// half is small, so it can also slide over the stars.
import { computed, ref, useId, useTemplateRef } from 'vue'

const value = defineModel<number | null>({ required: true })

const id = useId()
const nameOf = (stars: number) => (stars === 0.5 ? 'Half a star' : stars === 1 ? '1 star' : `${stars} stars`)

const shape = 'm12 2.5 2.9 6.2 6.800.8-5 4.700 1.300 6.700L12 17.600l-6 3.300 1.300-6.700-5-4.700 6.800-.8z'

const row = useTemplateRef('row')
/** What a click of the mouse or letting go with the finger would give. */
const offered = ref<number | null>(null)
const shown = computed(() => offered.value ?? value.value ?? 0)

/** Where the mouse is. The stars only follow it to another half, so that a click can be seen before it moves on. */
let pointed: number | undefined
/** Pressed, but it is not clear yet if the finger slides over the stars or scrolls the page. */
let start: PointerEvent | undefined
/** The id of the finger that slides. */
let sliding: number | undefined
/** Until the next press. A click that comes after sliding would take the rating back. */
let hasSlid = false

/** The rating at this place. Next to the stars, it is the closest one. */
function ratingAt(x: number) {
  const { left, width } = row.value!.getBoundingClientRect()
  const half = Math.floor(((x - left) / width) * 10) + 1
  return Math.min(10, Math.max(1, half)) / 2
}

function press(event: PointerEvent) {
  // A second finger changes nothing.
  if (!event.isPrimary) return
  hasSlid = false
  start = event.pointerType === 'mouse' ? undefined : event
}

function move(event: PointerEvent) {
  if (event.pointerType === 'mouse') return point(ratingAt(event.clientX))
  if (start?.pointerId === event.pointerId) {
    const [across, down] = [event.clientX - start.clientX, event.clientY - start.clientY].map(Math.abs) as [number, number]
    if (Math.max(across, down) < 8) return
    start = undefined
    if (down >= across) return
    row.value!.setPointerCapture(event.pointerId)
    sliding = event.pointerId
    hasSlid = true
  }
  if (sliding === event.pointerId) offered.value = ratingAt(event.clientX)
}

function point(stars: number) {
  if (stars !== pointed) offered.value = pointed = stars
}

function leave({ pointerType }: PointerEvent) {
  if (pointerType !== 'mouse') return
  pointed = undefined
  offered.value = null
}

/** When the browser takes the finger away, the rating is as it was before. */
function letGo(event: PointerEvent) {
  if (start?.pointerId === event.pointerId) start = undefined
  if (sliding !== event.pointerId) return
  sliding = undefined
  offered.value = null
  if (event.type === 'pointerup') value.value = ratingAt(event.clientX)
}

/** Clicks of the keyboard have no detail. */
function skipClick(event: MouseEvent) {
  if (!hasSlid || !event.detail) return
  event.stopPropagation()
  event.preventDefault()
}

/** Another click on the chosen rating takes it back. For a new one, the change comes after this. */
function click(stars: number) {
  offered.value = null
  if (value.value === stars) value.value = null
}
</script>

<template>
  <div class="rating" role="radiogroup" :aria-labelledby="id">
    <div class="text">
      <span :id="id" class="label">Your rating</span>
      <!-- Always there, so that nothing moves. The chosen star already says the number to screen readers. -->
      <span class="number" aria-hidden="true">{{ shown || '' }}</span>
    </div>
    <!-- For the keyboard and for screen readers. The arrow keys go from here to the stars. -->
    <input
      type="radio"
      class="hidden"
      :name="id"
      value=""
      aria-label="No rating"
      :checked="value === null"
      @change="value = null"
    />
    <div
      ref="row"
      class="stars"
      @pointerdown="press"
      @pointermove="move"
      @pointerup="letGo"
      @pointercancel="letGo"
      @pointerleave="leave"
      @click.capture="skipClick"
    >
      <div v-for="star in 5" :key="star" class="star" :class="{ full: star <= shown, half: star - 0.5 === shown }">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <template v-if="star - 0.5 === shown">
            <clipPath :id="`${id}-half`"><rect width="12" height="24" /></clipPath>
            <path class="part" :clip-path="`url(#${id}-half)`" :d="shape" />
          </template>
          <path :d="shape" />
        </svg>
        <label v-for="stars in [star - 0.5, star]" :key="stars">
          <input
            type="radio"
            class="hidden"
            :name="id"
            :value="stars"
            :aria-label="nameOf(stars)"
            :checked="value === stars"
            @click="click(stars)"
            @change="value = stars"
          />
        </label>
      </div>
    </div>
  </div>
</template>

<style scoped>
.rating {
  position: relative;
  display: flex;
  /* On very narrow screens, the stars are below the text. */
  flex-wrap: wrap;
  align-items: center;
  border-radius: 8px;
}

.text {
  position: relative;
  display: flex;
  flex: 1;
  align-items: baseline;
  font-size: 0.875rem;
  gap: 6px;
}

.label {
  font-weight: 600;
  white-space: nowrap;
}

.number {
  min-width: 1.5em;
  color: var(--color-accent);
  font-variant-numeric: tabular-nums;
  font-weight: 700;
}

/* The browser only scrolls up and down here, and leaves the other direction to the stars. */
.stars {
  display: flex;
  touch-action: pan-y;
}

.star {
  position: relative;
  display: grid;
  width: 44px;
  height: 44px;
  border-radius: 8px;
  color: var(--color-border);
  place-items: center;
}

/* On most phones, the number only fits next to the stars when they are a bit closer together. */
@container (max-width: 366px) {
  .stars {
    margin-right: -8px;
  }

  .star {
    width: 41px;
  }
}

.full,
.half {
  color: var(--color-accent);
}

/* Each one covers half of the star. */
label {
  position: absolute;
  cursor: pointer;
  inset: 0 50% 0 0;
}

label:last-child {
  inset: 0 0 0 50%;
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linejoin: round;
  stroke-width: 1.5;
}

.full path,
.part {
  fill: currentColor;
}

/* It ends with a straight edge in the middle, inside the outline of the whole star. */
.part {
  stroke: none;
}

/* Without a rating, the focus is on all stars together. */
.star:has(:focus-visible),
.rating:has(> :focus-visible) {
  outline: 2px solid var(--color-accent);
}
</style>
