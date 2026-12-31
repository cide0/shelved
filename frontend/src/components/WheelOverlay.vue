<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useId, useTemplateRef } from 'vue'
import { bookmarkNames } from '../../../shared/bookmarks.ts'
import { exclusive, type Prize } from '../../../shared/wheel.ts'
import { startAudio } from '../audio.ts'
import { bookmarkSize, pictureOf } from '../bookmarks.ts'
import { formatCoins, landCoins } from '../coins.ts'
import { isCalm } from '../device.ts'
import { useDialog } from '../dialog.ts'
import { countdown, loadSpins, spinsLeft, stopTurning, takeSpin, turning, type Win } from '../spins.ts'
import { bannerTime, celebrate, showTime } from '../wheel/celebration.ts'
import { prepareClinks } from '../wheel/clinks.ts'
import { prepareCoin } from '../wheel/coinPicture.ts'
import { clearSky } from '../wheel/confetti.ts'
import { landingAngle, startAngle } from '../wheel/fields.ts'
import { flyCoins } from '../wheel/flyingCoins.ts'
import { layerEmpty } from '../wheel/layer.ts'
import { turnWheel } from '../wheel/turning.ts'
import BookmarksOverlay from './BookmarksOverlay.vue'
import CoinIcon from './CoinIcon.vue'
import IconButton from './IconButton.vue'
import WheelDisc from './WheelDisc.vue'
import WheelPointer from './WheelPointer.vue'

const emit = defineEmits<{ close: [] }>()

const dialog = useTemplateRef('dialog')
const panel = useTemplateRef('panel')
const closing = useTemplateRef('closing')
const machine = useTemplateRef('machine')
const disc = useTemplateRef('disc')
const pointer = useTemplateRef('pointer')
const titleId = useId()

/** The last win, until the next spin. */
const won = shallowRef<Win>()
/** The wheel can't be turned again while coins are still flying. */
const celebrating = ref(false)
const problem = ref<string>()

const canSpin = computed(() => !turning.value && !celebrating.value && spinsLeft.value > 0)
const isEmpty = computed(() => !turning.value && !won.value && spinsLeft.value < 1)
const spinsText = computed(() => (spinsLeft.value === 1 ? 'spin' : 'spins'))
const banner = computed(() => {
  const tier = won.value?.prize.tier
  const time = tier && bannerTime[tier]
  const text = tier === 'exclusive' ? 'Exclusive!' : tier === 'jackpot' ? 'Jackpot!' : 'Big win!'
  return time && { text, time: `${time}ms` }
})

/** Whether the window with all bookmarks is open. */
const showingBookmarks = ref(false)

let gone = false
const events = useDialog(dialog, close)
function close() {
  if (!turning.value) return emit('close')
  // Some browsers close it anyway when Esc or the back button of a phone is pressed twice.
  if (!gone && !dialog.value!.open) dialog.value!.showModal()
}

onMounted(async () => {
  prepareCoin(machine.value!.querySelector<SVGSVGElement>('.coin')!)
  // Now, as the first tick would come too late otherwise.
  startAudio()
  prepareClinks()
  const first = spinsLeft.value ? machine.value! : (closing.value!.$el as HTMLElement)
  first.focus({ preventScroll: true })
  const errors = await loadSpins()
  if (errors && !turning.value) problem.value = errors.form
})
onBeforeUnmount(() => (gone = true))

let angle = startAngle
async function turnTo(prize: Prize) {
  const from = angle
  angle = landingAngle(from, prize)
  if (isCalm()) return disc.value?.turnTo(angle)
  await turnWheel({
    from,
    to: angle,
    isOver: () => gone,
    draw(angle, swing) {
      disc.value!.turnTo(angle)
      pointer.value!.$el.style.transform = `rotate(${(-swing).toFixed(2)}deg)`
    },
  })
}

async function spin() {
  if (!canSpin.value) return
  startAudio()
  clearSky()
  won.value = undefined
  problem.value = undefined
  const { win, problem: text } = await takeSpin()
  if (!win) return void (problem.value = text)

  const { prize, coins } = win
  await turnTo(prize)
  stopTurning(win)
  // The page was left while the wheel was turning.
  if (gone) return landCoins(coins)
  won.value = win
  celebrating.value = true
  celebrate(prize.tier, panel.value!, machine.value!)
  const landed = coins ? flyCoins(coins, machine.value!) : undefined
  machine.value!.focus({ preventScroll: true })
  await Promise.all([showTime(prize.tier), landed])
  await layerEmpty()
  celebrating.value = false
}
</script>

<template>
  <dialog
    ref="dialog"
    :aria-labelledby="titleId"
    v-on="events"
    @keydown.esc="turning && $event.preventDefault()"
  >
    <div ref="panel" class="panel" :class="won?.prize.tier">
      <div class="view">
        <header>
          <h2 :id="titleId" class="golden">Wheel of Fortune</h2>
          <!-- Its place stays free without it, so that the wheel does not move. -->
          <p class="countdown">
            <template v-if="countdown">
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3.5 2" />
              </svg>
              <span class="hidden">Next free spin in </span>{{ countdown }}
            </template>
          </p>
          <IconButton class="help" label="The exclusive bookmarks" :disabled="turning || celebrating" @click="showingBookmarks = true">
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2">
                <circle cx="12" cy="12" r="9" />
                <path d="M9.2 9.8a2.8 2.8 0 1 1 4.3 2.3c-1 .7-1.5 1.1-1.5 1.9" />
              </g>
              <circle cx="12" cy="17" r="1.2" fill="currentColor" />
            </svg>
          </IconButton>
          <IconButton ref="closing" class="close" label="Close" :disabled="turning" @click="close">
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" />
            </svg>
          </IconButton>
        </header>

        <!-- The whole wheel is the button. -->
        <div
          ref="machine"
          class="machine"
          :class="{ empty: isEmpty }"
          role="button"
          :tabindex="isEmpty ? -1 : 0"
          :aria-disabled="!canSpin"
          :aria-label="`Spin the wheel, ${spinsLeft} ${spinsText} left`"
          @click="spin"
          @keydown.enter.space.prevent="spin"
        >
          <div class="rays"></div>
          <WheelDisc ref="disc" :won="won?.prize" />
          <svg class="rim" viewBox="-100 -100 200 200" aria-hidden="true">
            <circle r="95.5" class="outer" />
            <circle r="91.8" class="inner" />
          </svg>
          <div class="hub" aria-hidden="true">
            <span class="count">{{ spinsLeft }}</span>
            <span class="unit">{{ spinsText }}</span>
          </div>
          <WheelPointer ref="pointer" class="pointer" />
          <p v-if="banner" class="banner" :style="{ '--time': banner.time }" aria-hidden="true">
            <span class="shadow">{{ banner.text }}</span>
            <span class="golden">{{ banner.text }}</span>
          </p>
          <div v-if="won?.bookmark && banner" class="trophy" :style="{ '--time': banner.time }" aria-hidden="true">
            <img :src="pictureOf(won.bookmark)" :width="bookmarkSize.width" :height="bookmarkSize.height" alt="" />
          </div>
        </div>

        <div class="result" role="status">
          <template v-if="won">
            <template v-if="won.bookmark">
              <p class="win">New bookmark: {{ bookmarkNames[won.bookmark] }}</p>
              <p class="note">Choose it behind the question mark, or in a book you’re reading.</p>
            </template>
            <template v-else-if="won.coins">
              <p class="win"><CoinIcon />+{{ formatCoins(won.coins) }} coins</p>
              <p v-if="won.prize.id === exclusive" class="note">You already have all exclusive bookmarks.</p>
            </template>
            <template v-else-if="won.prize.respins">
              <p class="win">+{{ won.prize.respins }} respins!</p>
              <p class="note">Saved for whenever you like.</p>
            </template>
            <template v-else>
              <p class="win">Nothing this time</p>
              <p class="note">Better luck next spin.</p>
            </template>
          </template>
          <p v-else-if="problem" class="problem" role="alert">{{ problem }}</p>
        </div>
      </div>
    </div>
  </dialog>
  <BookmarksOverlay v-if="showingBookmarks" @close="showingBookmarks = false" />
</template>

<style scoped>
/* Held from the top and not in the middle, so that a win below the wheel makes the panel longer instead of moving
   the wheel. A third of the free room is above it, and on phones half of it. */
dialog {
  --wheel: min(460px, calc(100vw - 4.5rem), calc(100dvh - 17rem));
  --top: max(0.75rem, calc((100dvh - var(--wheel) - 13rem) / 3));

  width: 100%;
  max-width: none;
  height: 100%;
  max-height: none;
  padding: var(--top) 16px 0.75rem;
  border: 0;
  background: none;
  color: inherit;
}

/* Coins fly over the page here, which would be slow with a filter like the one of the other overlays. */
dialog::backdrop {
  background: color-mix(in srgb, var(--color-shadow) 70%, transparent);
}

.panel {
  --win-color: var(--color-accent);

  display: grid;
  max-width: 560px;
  max-height: 100%;
  border: 1px solid var(--color-surface);
  border-radius: 12px;
  margin: 0 auto;
  background: radial-gradient(
    circle at 50% 38%,
    color-mix(in srgb, var(--color-accent) 24%, var(--color-surface)),
    var(--color-surface) 70%
  );
  grid-template-columns: 100%;
  overflow: hidden auto;
  overscroll-behavior: contain;
}

/* Cuts off the rays, which reach far past the wheel. The panel would scroll otherwise. */
.view {
  display: flex;
  flex-direction: column;
  align-items: center;
  /* With the border, the X is as far from the corner as in the other overlays. */
  padding: 15px 15px 1.25rem;
  gap: 0.75rem;
  overflow: clip;
}

/* Brighter than its field, which has the accent color itself. */
.epic {
  --win-color: color-mix(in srgb, var(--color-accent), var(--color-text) 45%);
}

.jackpot {
  --win-color: var(--color-gold-bright);
}

.exclusive {
  --win-color: var(--color-holo-pink);
}

header {
  display: grid;
  align-items: center;
  align-self: stretch;
  padding-left: 5px;
  gap: 0.125rem 0.5rem;
  grid-template-columns: 1fr auto auto;
}

h2,
p {
  margin: 0;
}

h2 {
  font-size: 1.375rem;
  font-weight: 800;
  justify-self: start;
  letter-spacing: 0.02em;
  white-space: nowrap;
}

/* Polished gold, with a band of light that runs over it. */
.golden {
  background:
    linear-gradient(
        110deg,
        transparent 40%,
        var(--color-gold-bright) 46%,
        var(--color-gold-shine) 50%,
        var(--color-gold-bright) 54%,
        transparent 60%
      )
      0 0 / 250% 100% no-repeat,
    linear-gradient(
      110deg,
      var(--color-gold-deep),
      var(--color-gold) 30%,
      var(--color-gold-bright) 50%,
      var(--color-gold) 70%,
      var(--color-gold-deep)
    );
  background-clip: text;
  color: transparent;
}

.countdown {
  display: flex;
  min-height: 1lh;
  align-items: center;
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  gap: 6px;
  white-space: nowrap;
}

.countdown svg {
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.help {
  align-self: start;
  grid-area: 1 / 2 / 3;
}

.close {
  align-self: start;
  grid-area: 1 / 3 / 3;
}

:is(.help, .close):disabled {
  opacity: 0.4;
  pointer-events: none;
}

.machine {
  position: relative;
  width: var(--wheel);
  height: var(--wheel);
  flex: none;
  border-radius: 50%;
  margin-top: 1.75rem;
  cursor: pointer;
  isolation: isolate;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}

.machine[aria-disabled='true'] {
  cursor: default;
}

.machine:focus-visible {
  outline-offset: 6px;
}

.empty {
  filter: grayscale(1) brightness(0.6);
  pointer-events: none;
}

.rim {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  fill: none;
  filter: drop-shadow(0 10px 22px color-mix(in srgb, var(--color-shadow) 60%, transparent));
  overflow: visible;
  pointer-events: none;
}

.outer {
  stroke: var(--color-wheel-rim);
  stroke-width: 8;
}

.inner {
  stroke: var(--color-wheel-edge);
}

.hub {
  position: absolute;
  top: 42%;
  left: 42%;
  display: flex;
  width: 16%;
  height: 16%;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--color-wheel-rim);
  box-shadow:
    0 0 0 1px var(--color-wheel-edge),
    0 4px 12px color-mix(in srgb, var(--color-shadow) 60%, transparent);
  line-height: 1;
}

.count {
  font-size: calc(var(--wheel) * 0.06);
  font-weight: 900;
}

.unit {
  margin-top: 0.1em;
  color: var(--color-text-muted);
  font-size: calc(var(--wheel) * 0.022);
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

/* It swings around its pin. */
.pointer {
  position: absolute;
  z-index: 2;
  top: -7%;
  left: 44.75%;
  width: 10.5%;
  filter: drop-shadow(0 3px 4px color-mix(in srgb, var(--color-shadow) 65%, transparent));
  transform-origin: 50% 32%;
}

/* The light behind the wheel for bigger wins. */
.rays {
  position: absolute;
  z-index: -1;
  background: repeating-conic-gradient(
    from 0deg,
    color-mix(in srgb, var(--win-color) 50%, transparent) 0deg 7deg,
    transparent 7deg 20deg
  );
  inset: -45%;
  mask-image: radial-gradient(circle, var(--color-shadow) 20%, transparent 66%);
  opacity: 0;
  pointer-events: none;
}

:is(.rare, .epic, .jackpot, .exclusive) .rays {
  opacity: 1;
}

.banner {
  position: absolute;
  z-index: 3;
  top: 50%;
  left: 50%;
  display: grid;
  font-size: clamp(2.25rem, 12vw, 3.5rem);
  font-weight: 900;
  letter-spacing: 0.02em;
  line-height: 1.5;
  opacity: 0;
  pointer-events: none;
  text-transform: uppercase;
  translate: -50% -50%;
  white-space: nowrap;
}

.banner span {
  position: relative;
  grid-area: 1 / 1;
}

/* The won bookmark stands in the light in front of the wheel, and the text runs across it. */
.trophy {
  position: absolute;
  z-index: 2;
  top: 50%;
  left: 50%;
  height: 92%;
  filter: drop-shadow(0 0 26px var(--color-holo-lilac)) drop-shadow(0 10px 18px var(--color-shadow));
  opacity: 0;
  pointer-events: none;
  translate: -50% -50%;
}

.trophy img {
  display: block;
  width: auto;
  height: 100%;
}

/* It shimmers like its field. */
.exclusive .banner .golden {
  background: linear-gradient(
    110deg,
    var(--color-holo-ice),
    var(--color-holo-shine) 25%,
    var(--color-holo-pink) 50%,
    var(--color-holo-shine) 75%,
    var(--color-holo-ice)
  );
  background-clip: text;
}

.exclusive .banner .shadow {
  color: var(--color-wheel-deep);
  text-shadow:
    0 3px 0 var(--color-wheel-deep),
    0 6px 16px var(--color-shadow);
}

.exclusive .banner {
  top: 74%;
}

/* On a layer of its own below the letters, so that the light on them doesn't paint it again and again. */
.shadow {
  color: var(--color-gold-deep);
  text-shadow:
    0 3px 0 var(--color-gold-deep),
    0 6px 16px var(--color-shadow);
  will-change: transform;
}

.result {
  display: flex;
  min-height: 3.75rem;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.125rem;
  text-align: center;
}

/* No room is kept for it, so the panel ends right below the wheel. */
.result:not(:has(p)) {
  min-height: 0;
}

.win {
  display: flex;
  align-items: center;
  font-size: 1.5rem;
  font-weight: 800;
  gap: 0.45rem;
}

.win svg {
  width: 1.3em;
  height: 1.3em;
}

.none .win {
  color: var(--color-text-muted);
}

.rare .win {
  color: var(--color-accent);
}

:is(.epic, .jackpot) .win {
  color: var(--color-gold-bright);
}

.jackpot .win {
  font-size: 1.875rem;
}

.exclusive .win {
  text-wrap: balance;
  color: var(--color-holo-lilac);
  font-size: 1.375rem;
}

.note {
  color: var(--color-text-muted);
  font-size: 0.9rem;
}

.problem {
  color: var(--color-danger);
}

/* On phones it opens in the middle. Apart from the wheel, the panel is 9rem high without a win. The wheel leaves
   enough room for one below it. */
@media (max-width: 600px) {
  dialog {
    --wheel: min(460px, calc(100vw - 4.5rem), calc(100dvh - 18.25rem));
    --top: max(0.75rem, calc((100dvh - var(--wheel) - 9rem) / 2));
  }
}

@media (max-width: 400px) {
  header {
    padding-left: 1px;
  }

  .countdown {
    font-size: 0.8125rem;
  }
}

/* Phones that are held sideways: the wheel is next to the text and not below it, where it would be tiny. */
@media (max-height: 500px) and (min-width: 560px) {
  dialog {
    --wheel: min(calc(100dvh - 5rem), calc(100vw - 20rem));
    --top: 0.75rem;
  }

  .panel {
    min-height: 100%;
    max-width: 660px;
  }

  .view {
    display: grid;
    padding: 15px;
    gap: 0 1rem;
    grid-template: auto 1fr / 1fr auto auto;
  }

  header {
    display: contents;
  }

  .countdown {
    align-self: start;
    grid-area: 2 / 1;
  }

  .close {
    grid-area: 1 / 3;
  }

  .help {
    align-self: end;
    grid-area: 2 / 3;
  }

  .machine {
    align-self: center;
    margin-top: 1rem;
    grid-area: 1 / 2 / 3;
  }

  .result {
    grid-area: 2 / 1;
  }
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .machine[aria-disabled='false']:hover {
    transform: scale(1.06);
  }
}

@media (prefers-reduced-motion: no-preference) {
  .panel,
  dialog::backdrop {
    animation: fade 0.15s ease-out;
  }

  .golden {
    animation: shine 2.6s ease-in-out infinite;
  }

  .machine {
    transition:
      transform 0.2s ease,
      filter 0.4s ease;
  }

  .trophy {
    animation:
      rise 0.9s cubic-bezier(0.2, 0.8, 0.3, 1.25) forwards,
      vanish 0.5s ease-in calc(0.85s + var(--time)) forwards;
  }

  .rays {
    animation: turn 12s linear infinite;
    transition: opacity 0.6s ease;
  }

  .win {
    animation: pop 0.55s cubic-bezier(0.2, 0.8, 0.3, 1.5);
  }

  .none .win {
    animation: sway 1.2s ease-in-out;
  }

  .banner {
    animation:
      slam 0.85s cubic-bezier(0.2, 0.8, 0.3, 1.2) forwards,
      blow-away 0.5s ease-in calc(0.85s + var(--time)) forwards;
  }
}

@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(40%) scale(0.4) rotate(-20deg);
  }
  to {
    opacity: 1;
    transform: rotate(6deg);
  }
}

@keyframes vanish {
  from {
    opacity: 1;
    transform: rotate(6deg);
  }
  to {
    opacity: 0;
    transform: rotate(6deg) scale(0.8);
  }
}

@keyframes fade {
  from {
    opacity: 0;
  }
}

@keyframes shine {
  0% {
    background-position:
      100% 0,
      0 0;
  }
  70%,
  100% {
    background-position:
      0% 0,
      0 0;
  }
}

@keyframes turn {
  to {
    rotate: 1turn;
  }
}

@keyframes pop {
  from {
    opacity: 0;
    transform: scale(0.3);
  }
}

@keyframes sway {
  0% {
    opacity: 0;
    transform: translateY(-6px);
  }
  40% {
    opacity: 1;
    transform: translateY(2px) rotate(-3deg);
  }
  70% {
    transform: translateY(1px) rotate(2deg);
  }
}

@keyframes slam {
  0% {
    opacity: 0;
    transform: scale(3) rotate(-14deg);
  }
  47% {
    opacity: 1;
    transform: scale(0.9) rotate(-7deg);
  }
  73% {
    transform: scale(1.06) rotate(-7deg);
  }
  100% {
    opacity: 1;
    transform: scale(1) rotate(-7deg);
  }
}

@keyframes blow-away {
  from {
    opacity: 1;
    transform: scale(1) rotate(-7deg);
  }
  to {
    opacity: 0;
    transform: scale(1.35) rotate(-7deg);
  }
}
</style>
