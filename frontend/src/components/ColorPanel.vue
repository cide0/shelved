<script setup lang="ts">
// Mixes a color for the plastic shelf, while the shelf next to it shows it. It is no window of its own: the shelf can
// still be moved and zoomed.
import { computed, nextTick, onMounted, onUnmounted, ref, useId, useTemplateRef } from 'vue'
import { readyColors } from '../../../shared/shelf.ts'
import { mix, partsOf } from '../mixing.ts'
import AppButton from './AppButton.vue'
import IconButton from './IconButton.vue'

const color = defineModel<string>({ required: true })
const emit = defineEmits<{
  /** Keeps the color. */
  done: []
  /** The old color comes back. */
  close: []
}>()

/** Gray colors say nothing about the hue, and black ones nothing about the saturation, so they are kept here. */
const parts = ref(partsOf(color.value))
function change(next: Partial<typeof parts.value>) {
  parts.value = { ...parts.value, ...next }
  color.value = mix(parts.value)
}
function choose(ready: string) {
  parts.value = partsOf(ready)
  color.value = ready
}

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

/** Turning a gray or black shelf to another color shows that color. */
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

/** Esc belongs to a window on top of the page or to the search first. */
function pressEsc(event: KeyboardEvent) {
  if (event.key !== 'Escape' || document.querySelector('dialog[open], .held')) return
  if (!(event.target as Element).closest?.('[role="search"]')) emit('close')
}

const titleId = useId()
const panel = useTemplateRef('panel')
onMounted(async () => {
  window.addEventListener('keydown', pressEsc)
  // The shop gives the focus back to its button first.
  await nextTick()
  panel.value?.focus({ preventScroll: true })
})
onUnmounted(() => {
  window.removeEventListener('keydown', pressEsc)
  if (document.activeElement === document.body) document.querySelector<HTMLElement>('[data-balance]')?.focus()
})
</script>

<template>
  <section
    ref="panel"
    role="dialog"
    :aria-labelledby="titleId"
    tabindex="-1"
    :style="{ '--chosen': color, '--turn': parts.hue }"
  >
    <header>
      <h2 :id="titleId">Shelf color</h2>
      <IconButton label="Close" @click="emit('close')">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" />
        </svg>
      </IconButton>
    </header>
    <div
      ref="shade"
      class="shade"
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
    <div class="ready" role="group" aria-label="Ready colors">
      <button
        v-for="ready in readyColors"
        :key="ready.name"
        type="button"
        :aria-label="ready.name"
        :aria-pressed="ready.color === color"
        :style="{ background: ready.color }"
        @click="choose(ready.color)"
      />
    </div>
    <AppButton class="done" @click="emit('done')">Done</AppButton>
  </section>
</template>

<style scoped>
section {
  display: flex;
  width: 342px;
  flex: none;
  flex-direction: column;
  padding: 12px 20px 20px;
  border: 1px solid var(--color-surface-hover);
  border-radius: 12px;
  background: var(--color-surface);
  box-shadow: 0 24px 64px color-mix(in srgb, var(--color-shadow) 80%, transparent);
  gap: 16px;
  outline: none;
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-right: -8px;
}

h2 {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 800;
  letter-spacing: -0.01em;
}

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

.ready {
  display: flex;
  justify-content: space-between;
}

.ready button {
  position: relative;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-text) 25%, transparent);
  cursor: pointer;
}

@media (max-width: 349px), (max-height: 500px) {
  .ready button {
    width: 28px;
    height: 28px;
  }
}

/* Fingers also hit the space between them. */
.ready button::after {
  position: absolute;
  content: '';
  inset: -6px -3px;
}

.ready [aria-pressed='true'] {
  box-shadow:
    0 0 0 3px var(--color-surface),
    0 0 0 5px var(--color-accent);
}

.shade:focus-visible,
input:focus-visible,
.ready button:focus-visible {
  outline: 2px solid var(--color-text);
  outline-offset: 4px;
}

@media (max-width: 759px) and (min-height: 501px) {
  section {
    width: auto;
    padding: 8px 16px 16px;
    gap: 14px;
  }
}

/* Small screens: the shelf needs its part of them too. */
@media (max-height: 660px) {
  section {
    padding: 6px 16px 12px;
    gap: 10px;
  }

  .shade {
    height: 60px;
  }

  .done {
    min-height: 44px;
  }
}

@media (max-height: 500px) {
  section {
    width: 300px;
    justify-content: space-between;
  }

  .shade {
    min-height: 40px;
    flex: 0 1 120px;
  }
}
</style>
