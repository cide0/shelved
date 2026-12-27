<script setup lang="ts">
// Mixes any color: a field with all shades of a color, and a slider for the color itself. Both are next to each other in
// the element around them.
import { computed, ref, useTemplateRef, watch } from 'vue'
import { mix, partsOf } from '../mixing.ts'

const color = defineModel<string>({ required: true })

/** Gray colors say nothing about the hue, and black ones nothing about the saturation, so they are kept here. */
const parts = ref(partsOf(color.value))
function change(next: Partial<typeof parts.value>) {
  parts.value = { ...parts.value, ...next }
  color.value = mix(parts.value)
}
watch(color, (now) => {
  // A ready color was chosen next to it.
  if (now !== mix(parts.value)) parts.value = partsOf(now)
})

const limit = (value: number) => Math.min(1, Math.max(0, value))
const shade = useTemplateRef('shade')
function point({ clientX, clientY, buttons }: PointerEvent) {
  if (!buttons) return
  const { left, top, width, height } = shade.value!.getBoundingClientRect()
  change({ saturation: limit((clientX - left) / width), brightness: 1 - limit((clientY - top) / height) })
}
function press(event: PointerEvent) {
  shade.value!.setPointerCapture(event.pointerId)
  point(event)
}

const steps: Record<string, [saturation: number, brightness: number]> = {
  ArrowLeft: [-0.05, 0],
  ArrowRight: [0.05, 0],
  ArrowUp: [0, 0.05],
  ArrowDown: [0, -0.05],
}
function step(event: KeyboardEvent) {
  const way = steps[event.key]
  if (!way) return
  event.preventDefault()
  const { saturation, brightness } = parts.value
  change({ saturation: limit(saturation + way[0]), brightness: limit(brightness + way[1]) })
}

/** Turning gray or black to another color shows that color. */
function turn(event: Event) {
  const { saturation, brightness } = parts.value
  change({
    hue: Number((event.target as HTMLInputElement).value),
    saturation: saturation < 0.05 ? 0.7 : saturation,
    brightness: brightness < 0.2 ? 0.9 : brightness,
  })
}

const percent = (value: number) => Math.round(value * 100)
const shadeText = computed(() => `${percent(parts.value.saturation)}% strong, ${percent(parts.value.brightness)}% bright`)
</script>

<template>
  <div
    ref="shade"
    class="shade"
    :style="{ '--chosen': color, '--turn': parts.hue }"
    role="slider"
    tabindex="0"
    aria-label="Shade"
    aria-valuemin="0"
    aria-valuemax="100"
    :aria-valuenow="percent(parts.brightness)"
    :aria-valuetext="shadeText"
    @pointerdown="press"
    @pointermove="point"
    @keydown="step"
  >
    <i :style="{ left: `${parts.saturation * 100}%`, top: `${100 - parts.brightness * 100}%` }" />
  </div>
  <input type="range" min="0" max="359" aria-label="Color" :value="Math.round(parts.hue)" @input="turn" />
</template>

<style scoped>
.shade {
  position: relative;
  height: 120px;
  border-radius: 8px;
  background:
    linear-gradient(transparent, var(--color-shadow)),
    linear-gradient(90deg, var(--color-text), transparent),
    hsl(from var(--color-hue) var(--turn) s l);
  cursor: crosshair;
  touch-action: none;
}

.shade i {
  position: absolute;
  width: 24px;
  height: 24px;
  margin: -12px;
  border-radius: 50%;
  background: var(--chosen);
  box-shadow:
    0 0 0 3px var(--color-text),
    0 2px 8px color-mix(in srgb, var(--color-shadow) 70%, transparent);
}

input {
  width: 100%;
  height: 24px;
  margin: 0;
  appearance: none;
  background: linear-gradient(90deg in hsl longer hue, var(--color-hue), var(--color-hue));
  border-radius: 12px;
  cursor: pointer;
  touch-action: none;
}

/* A list of both would be left out by each browser, as it only knows one of them. */
input::-webkit-slider-thumb {
  width: 28px;
  height: 28px;
  appearance: none;
  background: var(--color-text);
  border-radius: 50%;
  box-shadow: 0 2px 8px color-mix(in srgb, var(--color-shadow) 60%, transparent);
}

input::-moz-range-thumb {
  width: 28px;
  height: 28px;
  border: 0;
  background: var(--color-text);
  border-radius: 50%;
  box-shadow: 0 2px 8px color-mix(in srgb, var(--color-shadow) 60%, transparent);
}

.shade:focus-visible,
input:focus-visible {
  outline: 2px solid var(--color-text);
  outline-offset: 4px;
}

/* Small screens: what is colored needs its part of them too. */
@media (max-height: 660px) {
  .shade {
    height: 60px;
  }
}

@media (max-height: 500px) {
  .shade {
    min-height: 40px;
    flex: 0 1 120px;
  }
}
</style>
