<script setup lang="ts">
// The page that the user is on in a book, with a button on each side that turns one page. Holding one of them goes on.
// On phones, a tap on the number can open a window instead of the keyboard, which would cover the page.
import { computed, onUnmounted, ref, useId } from 'vue'
import { maxPages } from '../../../shared/books.ts'

const { page, pages, window = false, bare = false, field } = defineProps<{
  page: number
  /** How many the book has, if that is known. */
  pages: number | null
  /** The number is a button that asks for the window. */
  window?: boolean
  /** How many pages the book has is already said elsewhere. */
  bare?: boolean
  /**
   * It is a field of a form: every digit counts at once, Enter sends the form, and the backend says if there is no such
   * page. The ids are those of the input, for its label, and of the text about it.
   */
  field?: { id: string; text: string; isInvalid: boolean; autofocus: boolean }
}>()
const emit = defineEmits<{ change: [page: number]; ask: [] }>()

const id = useId()
const last = computed(() => Math.min(pages ?? maxPages, maxPages))
const isOfShown = computed(() => Boolean(pages) && !bare)
const descriptions = computed(() => [isOfShown.value && id, field?.text].filter(Boolean).join(' ') || undefined)
const inBook = (page: number) => Math.min(last.value, Math.max(0, page))

/** What is in the field while the user types. */
const typed = ref<string>()
/** For pageNumber.css. */
const digits = computed(() => (typed.value ?? `${page}`).length || 1)
function type(event: Event) {
  const input = event.target as HTMLInputElement
  input.value = input.value.replace(/\D/g, '')
  typed.value = input.value
  if (field && Number(input.value) !== page) emit('change', Number(input.value))
}
function finish() {
  const text = typed.value
  typed.value = undefined
  if (field) return
  if (text && inBook(Number(text)) !== page) emit('change', inBook(Number(text)))
}

function enter(event: KeyboardEvent) {
  if (field) return
  event.preventDefault()
  finish()
}

function step(way: number) {
  const next = inBook((typed.value ? Number(typed.value) : page) + way)
  typed.value = undefined
  if (next !== page) emit('change', next)
}

let timer: ReturnType<typeof setTimeout> | undefined
/** The click at the end of a long press has nothing left to do. */
let wasHeld = false
function hold({ button }: PointerEvent, way: number) {
  letGo()
  wasHeld = false
  if (button) return
  let count = 0
  const repeat = () => {
    wasHeld = true
    step(way * (count++ > 24 ? 5 : 1))
    timer = setTimeout(repeat, 90)
  }
  timer = setTimeout(repeat, 450)
}
const letGo = () => clearTimeout(timer)
onUnmounted(letGo)
function click(way: number) {
  if (!wasHeld) step(way)
  wasHeld = false
}
</script>

<template>
  <div class="stepper" role="group" aria-label="The page you’re on" :style="{ '--digits': digits }">
    <!-- Not disabled at the ends, as a disabled button loses the focus. -->
    <button
      type="button"
      class="step"
      aria-label="One page back"
      :aria-disabled="page <= 0"
      @pointerdown="hold($event, -1)"
      @pointerup="letGo"
      @pointerleave="letGo"
      @pointercancel="letGo"
      @contextmenu.prevent
      @click="click(-1)"
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 12h12" /></svg>
    </button>
    <button v-if="window" type="button" class="number" :aria-label="`Page ${page}. Type in another one`" @click="emit('ask')">
      {{ page }}
    </button>
    <input
      v-else
      :id="field?.id"
      class="number"
      name="page"
      :value="typed ?? page"
      inputmode="numeric"
      autocomplete="off"
      enterkeyhint="done"
      :maxlength="String(maxPages).length"
      :autofocus="field?.autofocus"
      :aria-label="field ? undefined : 'Page'"
      :aria-invalid="field?.isInvalid || undefined"
      :aria-describedby="descriptions"
      @focus="($event.target as HTMLInputElement).select()"
      @input="type"
      @keydown.enter="enter"
      @keydown.up.prevent="step(1)"
      @keydown.down.prevent="step(-1)"
      @blur="finish"
    />
    <button
      type="button"
      class="step"
      aria-label="One page on"
      :aria-disabled="page >= last"
      @pointerdown="hold($event, 1)"
      @pointerup="letGo"
      @pointerleave="letGo"
      @pointercancel="letGo"
      @contextmenu.prevent
      @click="click(1)"
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 12h12M12 6v12" /></svg>
    </button>
    <span v-if="isOfShown" :id="id" class="of">of {{ pages }}</span>
  </div>
</template>

<style scoped>
.stepper {
  display: flex;
  align-items: center;
  gap: 6px;
}

button,
input {
  border: 0;
  color: inherit;
  font: inherit;
  touch-action: manipulation;
}

.step {
  display: grid;
  width: 44px;
  height: 44px;
  flex: none;
  padding: 0;
  border-radius: 50%;
  background: var(--color-surface-hover);
  cursor: pointer;
  place-items: center;
  -webkit-touch-callout: none;
  user-select: none;
  -webkit-user-select: none;
}

.step:active {
  background: color-mix(in srgb, var(--color-surface-hover), var(--color-text) 14%);
}

.step[aria-disabled='true'] {
  color: var(--color-border);
  cursor: not-allowed;
}

.number {
  width: 64px;
  height: 44px;
  padding: 0;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
  font-size: 1.125rem;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  text-align: center;
}

button.number {
  cursor: pointer;
}

.number[aria-invalid] {
  border-color: var(--color-danger);
}

.number:focus-visible {
  border-color: var(--color-accent);
  outline: 2px solid var(--color-accent);
  outline-offset: -1px;
}

.of {
  margin-left: 4px;
  color: var(--color-text-muted);
  font-size: 0.875rem;
  white-space: nowrap;
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 2;
}

@media (hover: hover) {
  .step:not([aria-disabled='true']):hover {
    background: color-mix(in srgb, var(--color-surface-hover), var(--color-text) 14%);
  }
}
</style>
