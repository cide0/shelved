<script setup lang="ts">
// A box drops in and hops until it is clicked. That costs the coins. A book with a random cover looks out of it, and
// the user pulls it out.
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, useId, useTemplateRef } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import { prices, tooFewCoins, type OwnCover } from '../../../shared/shop.ts'
import { canPay, formatCoins } from '../coins.ts'
import { glowOf, isAllUnboxed, loadPatterns, patternCount, patternOf, unboxCover, unboxedCount } from '../covers.ts'
import { isCalm, isPhone } from '../device.ts'
import { useDialog } from '../dialog.ts'
import { useSending } from '../sending.ts'
import { useDraggingOut } from '../unboxing/dragging.ts'
import { play } from '../unboxing/sounds.ts'
import AppButton from './AppButton.vue'
import BoxedBook from './BoxedBook.vue'
import CardboardBox from './CardboardBox.vue'
import IconButton from './IconButton.vue'
import PriceButton from './PriceButton.vue'

const { use } = defineProps<{
  /** The book that the cover is for, if there is one. */
  book?: { title: string; author: string }
  /** Puts the cover on it. */
  use?: (cover: OwnCover) => Promise<FormErrors | undefined>
}>()
const emit = defineEmits<{
  close: []
  /** Not on the book yet. */
  later: []
  again: []
}>()

const dialog = useTemplateRef('dialog')
const cardboard = useTemplateRef('cardboard')
const boxed = useTemplateRef('boxed')
const result = useTemplateRef('result')
const titleId = useId()

const state = ref<'arriving' | 'waiting' | 'opening' | 'pulling' | 'out'>('arriving')
const cover = shallowRef<OwnCover>()
const pattern = computed(() => patternOf(cover.value))
const problem = ref<string>()
/** The coins may be spent somewhere else while the box waits. */
const isTooExpensive = computed(() => state.value === 'waiting' && !canPay(prices.cover))
const click = isPhone() ? 'Tap' : 'Click'

let gone = false
onBeforeUnmount(() => (gone = true))

// While the box opens, the coins are already on their way.
const events = useDialog(dialog, close)
function close() {
  if (state.value !== 'opening') return emit('close')
  // Some browsers close it anyway when Esc or the back button of a phone is pressed twice.
  if (!gone && !dialog.value!.open) dialog.value!.showModal()
}

const wait = (time: number) => new Promise((resolve) => setTimeout(resolve, time))
/** One movement of something, until it is over or something else ends it. */
const move = (element: Element | null, frames: Keyframe[], options: KeyframeAnimationOptions) =>
  element?.animate(frames, options).finished.catch(() => {})

/** Where the book is in the box, how far it looks out, and everything in between. */
const poseAt = (y: number, scale: number) => `translateY(${y}%) scale(${scale})`
const inBox = poseAt(28, 0.52)
const lookingOut = poseAt(9, 0.52)

async function hop() {
  await wait(250)
  while (state.value === 'waiting' && !gone) {
    if (isTooExpensive.value) {
      await wait(700)
      continue
    }
    play('rattle', 0.08, 0.7)
    play('thud', 0.39, 0.45)
    await move(
      cardboard.value!.box,
      [
        { transform: 'none' },
        { transform: 'translateY(2%) scale(1.05, 0.93)', offset: 0.14 },
        { transform: 'translateY(-18%) rotate(-5deg) scale(0.97, 1.04)', offset: 0.42 },
        { transform: 'translateY(-12%) rotate(4deg)', offset: 0.62 },
        { transform: 'translateY(1%) scale(1.05, 0.94)', offset: 0.84 },
        { transform: 'none' },
      ],
      { duration: 480, easing: 'ease-in-out' },
    )
    await wait(700)
  }
}

async function waitForClick() {
  state.value = 'waiting'
  await nextTick()
  if (gone) return
  cardboard.value!.box!.focus({ preventScroll: true })
  if (!isCalm()) void hop()
}

onMounted(async () => {
  void loadPatterns()
  if (!isCalm()) {
    play('thud', 0.42, 0.8)
    await move(
      cardboard.value!.box,
      [
        { opacity: 0, transform: 'translateY(-120%) scale(0.9)' },
        { opacity: 1, transform: 'translateY(4%) scale(1.02, 0.96)', offset: 0.75 },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 520, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' },
    )
  }
  if (!gone) await waitForClick()
})

/** Only pays when the cover can also be shown. */
async function buy(): Promise<string | undefined> {
  if (!(await loadPatterns())) return 'The covers can’t be loaded. Reload the page to try again.'
  const errors = await unboxCover((bought) => (cover.value = bought))
  if (!errors?.form || errors.form === tooFewCoins) return errors?.form
  return `${errors.form} If your coins are gone, the new cover is already among your covers.`
}

async function open() {
  if (state.value !== 'waiting' || isTooExpensive.value) return
  state.value = 'opening'
  problem.value = await buy()
  if (gone) return
  if (!cover.value) return waitForClick()
  if (isCalm()) {
    part.value = 1
    return showResult()
  }

  const { box, lid } = cardboard.value!
  box!.getAnimations().forEach((animation) => animation.cancel())
  play('slide')
  await move(
    lid,
    [
      { transform: 'none', opacity: 1 },
      { transform: 'translate(-6%, 0) rotate(-1deg)', opacity: 1, offset: 0.2 },
      { transform: 'translate(90%, -8%) rotate(8deg)', opacity: 1, offset: 0.75 },
      { transform: 'translate(135%, 10%) rotate(18deg)', opacity: 0 },
    ],
    { duration: 600, easing: 'ease-in', fill: 'forwards' },
  )
  await wait(180)
  if (gone) return
  play('peek')
  const book = boxed.value!
  await move(book, [{ transform: inBox }, { transform: lookingOut }], {
    duration: 380,
    easing: 'cubic-bezier(0.2, 0.8, 0.3, 1.2)',
    fill: 'forwards',
  })
  await wait(520)
  if (gone) return
  play('sink')
  void move(box, [{ transform: 'none' }, { transform: 'translateY(2%) scale(1.04, 0.95)', offset: 0.5 }, { transform: 'none' }], {
    duration: 260,
    delay: 210,
    easing: 'ease-out',
  })
  await move(book, [{ transform: lookingOut }, { transform: inBox }], { duration: 300, easing: 'ease-in' })
  // They would go before the drawn position otherwise.
  book.getAnimations().forEach((animation) => animation.cancel())
  if (gone) return
  state.value = 'pulling'
  await nextTick()
  book.focus({ preventScroll: true })
}

const { part, moveTo, listeners } = useDraggingOut({
  canDrag: () => state.value === 'pulling',
  fallBack: () => play('sink'),
  async finish() {
    state.value = 'opening'
    play('pop')
    await moveTo(1, 420 - 200 * part.value)
    const end = poseAt(0, 1)
    await move(boxed.value, [{ transform: end }, { transform: poseAt(-6, 1.07), offset: 0.45 }, { transform: end }], {
      duration: isCalm() ? 0 : 380,
      easing: 'ease-out',
    })
    if (!gone) await showResult()
  },
})

async function showResult() {
  state.value = 'out'
  play('reveal')
  await nextTick()
  result.value!.querySelector<HTMLElement>('.accent')!.focus({ preventScroll: true })
}

/** The box falls down and fades while the book comes out. */
const styles = computed(() => {
  const fall = part.value ** 2
  return {
    book: { transform: poseAt(28 * (1 - part.value), 0.52 + 0.48 * part.value) },
    box: { transform: `translateY(${fall * 90}%) rotate(${fall * 8}deg)`, opacity: 1 - fall * part.value },
    rays: { opacity: part.value, scale: 0.4 + 0.6 * part.value },
  }
})

const using = reactive(useSending(async () => use!(cover.value!)))
</script>

<template>
  <dialog
    ref="dialog"
    :aria-labelledby="titleId"
    v-on="events"
    @keydown.esc="state === 'opening' && $event.preventDefault()"
  >
    <div class="panel">
      <div class="view" :class="state" :style="{ '--glow': pattern && glowOf(pattern) }">
        <div class="rays" aria-hidden="true" :style="styles.rays"></div>
        <IconButton class="close" label="Close" :disabled="state === 'opening'" @click="close">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" />
          </svg>
        </IconButton>
        <div class="stage">
          <div
            v-if="cover"
            ref="boxed"
            class="boxed"
            :style="styles.book"
            :role="state === 'pulling' ? 'button' : undefined"
            :tabindex="state === 'pulling' ? 0 : undefined"
            :aria-label="state === 'pulling' ? 'Pull the book out of the box' : undefined"
            v-on="listeners"
          >
            <BoxedBook :cover="cover" :title="book?.title" :author="book?.author" :class="{ swaying: state === 'out' }" />
          </div>
          <CardboardBox
            v-if="state !== 'out'"
            ref="cardboard"
            class="box"
            :class="{ gray: isTooExpensive }"
            :style="styles.box"
            :disabled="state !== 'waiting' || isTooExpensive"
            @click="open"
          />
        </div>
        <div ref="result" class="result" role="status">
          <h2 :id="titleId" :class="{ hidden: state !== 'out' }">
            {{ state === 'out' ? pattern?.name : 'Random cover' }}
          </h2>
          <p v-if="problem || isTooExpensive" class="problem" role="alert">{{ problem ?? tooFewCoins }}</p>
          <p v-if="state === 'waiting' && !isTooExpensive">{{ click }} the box to open it</p>
          <p v-else-if="state === 'pulling'">Drag the book out</p>
          <template v-else-if="state === 'out'">
            <p>
              <template v-if="unboxedCount !== undefined && patternCount">
                {{ formatCoins(unboxedCount) }} of {{ formatCoins(patternCount) }} unboxed
              </template>
            </p>
            <template v-if="book">
              <p v-if="using.errors.form" class="problem" role="alert">{{ using.errors.form }}</p>
              <div class="buttons">
                <AppButton :disabled="using.sending" @click="using.send()">Put it on the book</AppButton>
                <AppButton variant="outlined" :disabled="using.sending" @click="emit('later')">Keep for later</AppButton>
              </div>
            </template>
            <template v-else>
              <p class="help">Take a book off your shelf and choose “Change cover” to use it.</p>
              <div class="buttons">
                <PriceButton
                  variant="outlined"
                  :price="prices.cover"
                  :disabled="isAllUnboxed"
                  @click="emit('again')"
                >
                  Unbox another
                </PriceButton>
                <AppButton @click="emit('close')">Done</AppButton>
              </div>
            </template>
          </template>
        </div>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  width: 100%;
  max-width: none;
  height: 100%;
  max-height: none;
  padding: 12px 16px;
  border: 0;
  background: none;
  color: inherit;
}

dialog[open] {
  display: grid;
  align-items: center;
  grid-template-rows: 100%;
  justify-items: center;
}

dialog::backdrop {
  backdrop-filter: brightness(32%);
  background: none;
}

.panel {
  width: 100%;
  max-width: 440px;
  max-height: 100%;
  border-radius: 12px;
  background: var(--color-surface);
  overflow: hidden auto;
  overscroll-behavior: contain;
}

/* Cuts off the rays, which reach far past the book. The panel would scroll otherwise. */
.view {
  --middle: 50%;

  position: relative;
  overflow: clip;
  background: radial-gradient(
    circle at var(--middle) 38%,
    color-mix(in srgb, var(--glow, var(--color-accent)) 24%, var(--color-surface)),
    var(--color-surface) 70%
  );
}

.close {
  position: absolute;
  z-index: 4;
  top: 16px;
  right: 16px;
}

.close:disabled {
  cursor: default;
  opacity: 0.35;
}

.rays {
  position: absolute;
  top: calc(171px * var(--small, 1));
  left: var(--middle);
  width: 620px;
  height: 620px;
  margin: -310px;
  background: repeating-conic-gradient(
    color-mix(in srgb, var(--glow, var(--color-accent)) 45%, transparent) 0 7deg,
    transparent 7deg 20deg
  );
  mask-image: radial-gradient(circle, var(--color-shadow) 12%, transparent 62%);
  pointer-events: none;
}

.stage {
  position: relative;
  overflow: hidden;
  height: 348px;
  user-select: none;
  zoom: var(--small, 1);
}

.boxed {
  position: absolute;
  z-index: 1;
  top: 42px;
  left: calc(50% - 86px);
  border-radius: 6px;
}

.pulling .boxed {
  cursor: grab;
  touch-action: none;
}

.pulling .boxed:active {
  cursor: grabbing;
}

.box {
  position: absolute;
  z-index: 2;
  bottom: 22px;
  left: calc(50% - 92px);
}

.gray {
  cursor: not-allowed;
  filter: grayscale(1) opacity(0.6);
}

/* The book behind it can be reached. */
.pulling .box {
  pointer-events: none;
}

/* The book itself is hidden behind it. */
.pulling .boxed:focus-visible + .box {
  outline: 2px solid var(--color-accent);
  outline-offset: 8px;
}

.result {
  position: relative;
  z-index: 3;
  min-height: 172px;
  padding: 0 24px 24px;
  text-align: center;
}

h2,
p {
  margin: 0;
}

h2 {
  margin-bottom: 2px;
  font-size: 1.5rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

p {
  min-height: 1lh;
  color: color-mix(in srgb, var(--color-text-muted), var(--color-text) 40%);
  font-size: 0.9375rem;
  line-height: 1.4;
}

.help {
  margin-top: 8px;
  text-wrap: balance;
}

.problem {
  margin-bottom: 8px;
  color: var(--color-danger);
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  margin-top: 18px;
  gap: 10px;
}

.buttons button {
  flex: 1 1 auto;
  padding-inline: 18px;
}

@media (max-height: 640px) {
  .view {
    --small: 0.76;
  }
}

/* Phones that are held sideways: the texts are next to the book. */
@media (max-height: 500px) and (min-width: 560px) {
  .panel {
    max-width: 700px;
  }

  .view {
    --small: min(1, (100dvh - 24px) / 348px);
    --middle: 25%;

    display: grid;
    align-items: center;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .result {
    min-height: 0;
    padding: 64px 24px 24px 0;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .panel,
  dialog::backdrop {
    animation: fade 0.15s ease-out;
  }

  .out .rays {
    animation: turn 26s linear infinite;
  }
}

@keyframes fade {
  from {
    opacity: 0;
  }
}

@keyframes turn {
  to {
    rotate: 1turn;
  }
}
</style>
