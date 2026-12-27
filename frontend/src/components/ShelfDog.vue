<script setup lang="ts">
// The dog bed on the floor in front of the shelf, and the wiener dog that lives in it.
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { bedPlace, type Dog } from '../../../shared/dog.ts'
import { shelfWidth } from '../../../shared/shelf.ts'
import bedPicture from '../assets/dog-bed.webp'
import dogPicture from '../assets/dog.webp'
import turnPicture from '../assets/dog-turn.webp'
import { isCalm, isPhone } from '../device.ts'
import { openWindows } from '../dialog.ts'
import { createClock } from '../dog/clock.ts'
import { besideBed, createDog } from '../dog/life.ts'
import { bedPoses, floorPoses, hopFits, positionOf, sheets, turnEnd, type Sheet } from '../dog/pictures.ts'
import { followEdge, onScreen } from '../moving.ts'
import DecorationBox from './DecorationBox.vue'
import DogName from './DogName.vue'
import DogTag from './DogTag.vue'
import type ZoomArea from './ZoomArea.vue'

const { bed, sections, readOnly, isResting, area } = defineProps<{
  bed: Dog
  /** How many sections the shelf has. */
  sections: number
  /** Visitors can only pet the dog. */
  readOnly: boolean
  /** While something hides the dog, such as an open book. */
  isResting: boolean
  /** It was just placed from the shop. */
  arrived: boolean
  /** During a search, it is as dark as the rest of the shelf. */
  missed: boolean
  area: InstanceType<typeof ZoomArea> | null
}>()
const emit = defineEmits<{
  move: [Dog]
  putAway: [byKeyboard: boolean]
}>()

/** How far the paws are above the lower edge of the shelf's part of the page, and the bed, which is behind them. */
const lane = 17
const bedLane = 51

const clock = createClock()
const life = createDog(clock, bed.x, () => shelfWidth(sections), addHeart)
const { dog } = life
void life.live()
watch(() => bed.x, life.moveBed)

/** It appears when all pictures are there. */
const isLoaded = ref(false)
const load = (address: string) => Object.assign(new Image(), { src: address }).decode()
Promise.all([bedPicture, dogPicture, turnPicture].map(load)).then(() => (isLoaded.value = true), () => {})

const isHidden = ref(document.hidden)
const checkHidden = () => (isHidden.value = document.hidden)
// Without big movements, it just sleeps.
const isLiving = computed(() => isLoaded.value && !isHidden.value && !isResting && !openWindows.value && !isCalm())
watch(isLiving, clock.run, { immediate: true })

interface Heart {
  id: number
  left: string
  bottom: string
}
const hearts = shallowRef<Heart[]>([])
let lastHeart = 0
function addHeart() {
  const x = (dog.inBed ? dog.bed + 110 : dog.x + dog.facing * 100) + Math.random() * 56 - 28
  const y = lane + (dog.inBed ? 118 : 134) + Math.random() * 14
  hearts.value = [...hearts.value, { id: ++lastHeart, left: `${x}px`, bottom: `${y}px` }]
}
const removeHeart = (heart: Heart) => (hearts.value = hearts.value.filter((other) => other !== heart))

function pet(event: PointerEvent) {
  if (event.button) return
  life.pet()
  life.stroke(true)
  if (event.pointerType !== 'mouse') showName()
}
const letGoOfDog = () => life.stroke(false)

const isTurning = computed(() => dog.doing === 'turning')
/** The picture before this one, if a part of it can still be seen. */
const before = computed(() => (dog.fade ? dog.before : undefined))
const unseen = 0.001
/** First this picture appears on the one before, and then that one goes. The dog is never transparent in between. */
const appearing = () => (before.value ? Math.max(unseen, Math.min(1, 2 - 2 * dog.fade)) : 1)
const going = (sheet: 'floor' | 'turn') => (before.value?.sheet === sheet ? Math.min(1, 2 * dog.fade) : unseen)
/** In the middle of the body, which stays where it is when the dog leans to the side. */
const leanHeight = 60
const size = ({ width, height }: Sheet) => ({ width: `${width}px`, height: `${height}px` })
const picture = (sheet: Sheet, number: number) => ({
  backgroundSize: `${sheet.columns * 100}% ${sheet.rows * 100}%`,
  backgroundPosition: positionOf(sheet, number),
})
/** The pictures of the jump are drawn with the body of the dog where it is in the other ones. */
function floorPicture(number: number) {
  const fit = hopFits[number - floorPoses.hop]
  return {
    ...picture(sheets.floor, number),
    transform:
      fit &&
      `translate(${fit.x}px, ${fit.y}px) rotate(${fit.turn}deg) matrix(1, 0, ${fit.lean / leanHeight}, 1, ${fit.lean}, 0)`,
  }
}
const turnLayer = computed(() => ({
  ...picture(sheets.turn, isTurning.value ? dog.picture : before.value?.sheet === 'turn' ? before.value.picture : 0),
  opacity: isTurning.value ? 1 : going('turn'),
}))
const beforeLayer = computed(() => ({
  ...floorPicture(before.value?.sheet === 'floor' ? before.value.picture : floorPoses.stand),
  opacity: going('floor'),
}))
const nowLayer = computed(() => ({
  ...floorPicture(isTurning.value ? floorPoses.stand : dog.picture),
  opacity: isTurning.value ? unseen : appearing(),
}))
// All of them are moved in 3D, so that browsers don't draw the shelf again with every step.
const bedStyle = computed(() => ({
  ...size(sheets.bed),
  bottom: `${bedLane - sheets.bed.base}px`,
  transform: `translate3d(${dog.bed - sheets.bed.width / 2}px, 0, 0)`,
}))
const dogStyle = computed(() => {
  const sheet = dog.inBed ? sheets.bed : sheets.floor
  return {
    ...size(sheet),
    bottom: `${(dog.inBed ? bedLane : lane) - sheet.base}px`,
    // Around the place between its paws.
    transformOrigin: `50% ${sheet.height - sheet.base}px`,
    transform:
      `translate3d(${dog.x - dog.lean - sheet.width / 2}px, ${-dog.y}px, 0) ` +
      `matrix(1, 0, ${-dog.lean / leanHeight}, 1, 0, 0) rotate(${dog.pitch}deg) scale(${dog.facing}, ${dog.squash})`,
  }
})
/** Which outline of the dog can be clicked. */
const shape = computed(() => {
  if (dog.inBed) return dog.doing === 'sleeping' ? 'sleeping' : 'awake'
  return dog.doing === 'turning' ? 'turning' : 'standing'
})

const layer = useTemplateRef('layer')
const holder = useTemplateRef('holder')

/** The bed is carried by the mouse or a finger, which was here in the pixels of the shelf at first. */
let drag: { from: number; pointer: PointerEvent; frame: number; last: number } | undefined
const isDragging = ref(false)
const xOf = ({ clientX }: PointerEvent) => (clientX - onScreen(area!).left) / onScreen(area!).scale
const dragged = () => bedPlace(bed.x + xOf(drag!.pointer) - drag!.from, sections)

function startDrag(start: PointerEvent, now: PointerEvent) {
  asked.value = undefined
  drag = { from: xOf(start), pointer: now, frame: requestAnimationFrame(carry), last: performance.now() }
  isDragging.value = true
  life.holdBed(true)
}

/** Near the edge of the shelf's part of the page, the view moves along. */
function carry() {
  const time = performance.now() - drag!.last
  drag!.last += time
  followEdge(area!, drag!.pointer, time, true)
  life.moveBed(dragged())
  drag!.frame = requestAnimationFrame(carry)
}

function endDrag(isDropped: boolean) {
  if (!drag) return
  cancelAnimationFrame(drag.frame)
  const x = isDropped ? dragged() : bed.x
  drag = undefined
  isDragging.value = false
  life.holdBed(false)
  life.moveBed(x)
  if (x !== bed.x) emit('move', { ...bed, x })
}

const isDragPointer = ({ pointerId }: PointerEvent) => pointerId === drag?.pointer.pointerId
const listeners = {
  pointermove: (event: PointerEvent) => void (isDragPointer(event) && (drag!.pointer = event)),
  pointerup: (event: PointerEvent) => {
    letGoOfDog()
    if (!isDragPointer(event)) return
    drag!.pointer = event
    endDrag(true)
  },
  pointercancel: (event: PointerEvent) => {
    letGoOfDog()
    if (isDragPointer(event)) endDrag(false)
  },
}
onMounted(() => {
  document.addEventListener('visibilitychange', checkHidden)
  for (const [name, listener] of Object.entries(listeners)) window.addEventListener(name, listener as EventListener)
})
onUnmounted(() => {
  clock.stop()
  endDrag(false)
  document.removeEventListener('visibilitychange', checkHidden)
  for (const [name, listener] of Object.entries(listeners)) window.removeEventListener(name, listener as EventListener)
})

/** The box with the name, and where the bed is on the screen. */
const asked = shallowRef<{ byKeyboard: boolean; x: number; top: number; bottom: number }>()
function ask(byKeyboard = false) {
  const { left, width, top, bottom } = holder.value!.getBoundingClientRect()
  asked.value = { byKeyboard, x: left + width / 2, top, bottom }
}
function closeBox() {
  asked.value = undefined
  holder.value?.focus({ preventScroll: true })
}
/** From there, the browser goes on to the dog by itself. */
function leaveBox(event: KeyboardEvent) {
  if (event.shiftKey) event.preventDefault()
  closeBox()
}
function putAway() {
  const { byKeyboard } = asked.value!
  asked.value = undefined
  emit('putAway', byKeyboard)
}

/** The view is another one now. A name that is being written is not lost. */
async function changeView() {
  if (!asked.value || !document.activeElement?.closest('.decoration input')) return void (asked.value = undefined)
  const { byKeyboard } = asked.value
  await nextTick()
  if (asked.value) ask(byKeyboard)
}
/** The new name is shown for a moment. */
function endNaming() {
  if (asked.value!.byKeyboard) closeBox()
  else asked.value = undefined
  showName()
}

const step = 40
function moveWithKey(event: KeyboardEvent) {
  const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
  if (!way || drag) return
  event.preventDefault()
  asked.value = undefined
  const x = bedPlace(bed.x + way * step, sections)
  if (x === bed.x) return
  emit('move', { ...bed, x })
  reveal(x)
}

/** What has the focus of the keyboard has a frame, which is equally thick at every zoom. */
const focused = ref<'bed' | 'dog'>()
const scale = computed(() => (focused.value && area?.view ? area.view.scale : undefined))
const reveal = (x: number) => area?.reveal({ x, y: layer.value!.offsetTop - 70, width: sheets.bed.width })
function focus(event: FocusEvent, what: 'bed' | 'dog') {
  if (!(event.target as Element).matches(':focus-visible')) return
  focused.value = what
  reveal(what === 'bed' ? bed.x : dog.x)
}

// The name above the dog, for the mouse, the keyboard, and for a moment after a touch.
const isHovered = ref(false)
/** Not while the mouse moves something else. */
const hover = ({ pointerType, buttons }: PointerEvent) => void (pointerType === 'mouse' && !buttons && (isHovered.value = true))
const isShown = ref(false)
let hiding: ReturnType<typeof setTimeout> | undefined
function showName() {
  clearTimeout(hiding)
  isShown.value = true
  hiding = setTimeout(() => (isShown.value = false), 2500)
}
onUnmounted(() => clearTimeout(hiding))

/** How far it is above the dog, in the pixels of the screen. */
const tagGap = 9
/** How far the top of the dog is above the lower edge of the layer. */
function topOfDog() {
  if (dog.doing === 'sleeping') return 125
  if (dog.inBed) {
    // Step by step while it wakes up and stands up.
    if (dog.picture < bedPoses.rise) return 125 + 9 * (dog.picture - bedPoses.wake)
    return dog.picture < bedPoses.sleep ? 161 + 6.8 * (dog.picture - bedPoses.rise) : 161
  }
  // Its head or its tail is higher in a jump, and its tail in the middle of a turn.
  if (dog.doing === 'hopping') return 145 + dog.y + 125 * Math.sin((Math.PI * Math.abs(dog.pitch)) / 180)
  return dog.doing === 'turning' ? 145 + 30 * Math.sin((Math.PI * dog.picture) / turnEnd) : 145
}
/** On the floor, the name is closer to the head, as there is only the low back in the middle. */
function towardsHead() {
  if (dog.inBed) return 0
  const turned = dog.doing === 'turning' ? Math.cos((Math.PI * dog.picture) / turnEnd) : 1
  // It gets there while the dog jumps away from its bed.
  const away = dog.doing === 'hopping' ? Math.min(1, Math.abs(dog.x - dog.bed) / besideBed) : 1
  return 80 * dog.facing * turned * away
}

const tag = computed(() => {
  if (!isHovered.value && !isShown.value && focused.value !== 'dog') return
  if (!isLoaded.value || !area?.view || isResting || openWindows.value || asked.value || isDragging.value) return
  // Visitors can't do anything about a missing name.
  if (!bed.name && readOnly) return
  const { left, top, scale } = onScreen(area)
  const edges = area.edges()
  const x = left + dog.x * scale
  // Only a dog that is walking gets out of sight.
  const half = 150 * scale
  if (x + half < edges.left || x - half > edges.right) return
  return {
    name: bed.name,
    x: x + towardsHead() * scale,
    y: top + (layer.value!.offsetTop - topOfDog()) * scale - tagGap,
    edges,
  }
})

const isOnBed = ({ target }: PointerEvent) => target === holder.value

defineExpose({
  isDragging,
  /** Whether a press on the shelf is on the dog or on its bed. Only then, the next two are for it. */
  isOn: ({ target }: PointerEvent) => target instanceof Node && layer.value!.contains(target),
  /** The bed follows the pointer, and the dog is stroked. Without a movement, there is still time for a second finger. */
  grab(start: PointerEvent, now: PointerEvent, isHeld: boolean) {
    if (isOnBed(start) && isHeld) return false
    if (isOnBed(start)) startDrag(start, now)
    return true
  },
  tap: (event: PointerEvent) => void (isOnBed(event) && ask()),
  /** Whether the focus is in the box. */
  isAsking: () => Boolean(asked.value && document.activeElement?.closest('.decoration')),
  closeBox,
  changeView,
  /** Without moving the focus. */
  hideBox: () => void (asked.value = undefined),
  /** The bed goes back to where it was. */
  cancel: () => endDrag(false),
})
</script>

<template>
  <div ref="layer" class="layer" :class="{ missed, arrived }" :style="{ '--scale': scale }">
    <template v-if="isLoaded">
      <span
        class="bed"
        :style="[bedStyle, picture(sheets.bed, dog.inBed ? dog.picture : bedPoses.empty)]"
        role="img"
        :aria-label="readOnly ? 'Dog bed' : undefined"
        :aria-hidden="!readOnly"
      />
      <!-- It goes and uncovers the picture that comes after it. -->
      <span
        v-if="before?.sheet === 'bed'"
        class="bed going"
        :style="[bedStyle, picture(sheets.bed, before.picture), { opacity: dog.fade }]"
      />
      <button
        v-if="!readOnly"
        ref="holder"
        type="button"
        class="holder"
        :class="{ dragging: isDragging }"
        :style="{ transform: `translate3d(${dog.bed - 178}px, 0, 0)` }"
        aria-label="Dog bed"
        @pointerdown="$event.pointerType === 'mouse' && $event.preventDefault()"
        @focus="focus($event, 'bed')"
        @blur="focused = undefined"
        @keydown="moveWithKey"
        @click="!$event.detail && ask(true)"
      />
      <!-- Only the outline of the dog can be clicked, so that the books behind it can still be reached. -->
      <button
        type="button"
        class="dog"
        :class="shape"
        :style="dogStyle"
        :aria-label="`Pet ${bed.name ?? 'the dog'}`"
        @pointerdown="$event.pointerType === 'mouse' && $event.preventDefault()"
        @focus="focus($event, 'dog')"
        @blur="focused = undefined"
        @click="!$event.detail && life.pet()"
      >
        <template v-if="!dog.inBed">
          <!-- All three are always drawn, so that the browser has them ready and the dog never blinks. -->
          <span class="picture turn" :class="{ turned: !isTurning }" :style="turnLayer" />
          <span class="picture" :style="beforeLayer" />
          <span class="picture" :style="nowLayer" />
        </template>
        <span class="outline" @pointerdown="pet" @pointerenter="hover" @pointermove="hover" @pointerleave="isHovered = false" />
      </button>
      <span v-if="dog.behindRim" class="bed rim" :style="[bedStyle, picture(sheets.bed, bedPoses.empty)]" />
      <svg
        v-for="heart in hearts"
        :key="heart.id"
        class="heart"
        :style="{ left: heart.left, bottom: heart.bottom }"
        viewBox="0 0 24 24"
        width="30"
        height="30"
        aria-hidden="true"
        @animationend="removeHeart(heart)"
      >
        <path d="M12 20s-7-4.500-9-9a4.800 4.800 0 0 1 9-3.500A4.800 4.800 0 0 1 21 11c-2 4.500-9 9-9 9z" fill="currentColor" />
      </svg>
    </template>
    <DecorationBox
      v-if="asked && !isDragging"
      name="Dog bed"
      v-bind="asked"
      :height="196"
      @put-away="putAway"
      @leave="leaveBox"
    >
      <DogName :name="bed.name" @saved="endNaming" />
    </DecorationBox>
    <DogTag v-if="tag" v-bind="tag" :hint="`${isPhone() ? 'Tap' : 'Click'} the bed to name your dog`" />
  </div>
</template>

<style scoped>
/* The line where the floor ends. In front of the books, but behind one that is picked or carried. */
.layer {
  position: absolute;
  z-index: 2;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 0;
}

.missed {
  filter: brightness(0.3);
}

.bed,
.holder,
.dog,
.heart {
  position: absolute;
  left: 0;
}

button {
  padding: 0;
  border: 0;
  background: none;
  outline: none;
}

.bed {
  background-image: url('../assets/dog-bed.webp');
  pointer-events: none;
}

/* The front of the bed, which hides the paws of the dog when it gets in and out. Without its shadow, which is there already. */
.rim {
  clip-path: polygon(
    9% 51%, 13% 52%, 14% 59%, 17.6% 61.3%, 21.2% 63.3%, 24.8% 64.9%, 28.4% 66.2%, 32% 67.2%, 35.6% 68%, 39.2% 68.5%,
    42.8% 68.8%, 46.4% 69%, 53.6% 69%, 57.2% 68.8%, 60.8% 68.5%, 64.4% 68%, 68% 67.2%, 71.6% 66.2%, 75.2% 64.9%,
    78.8% 63.3%, 82.4% 61.3%, 86% 59%, 87% 52%, 91% 51%, 91% 62%, 87% 69%, 79% 76%, 68% 81%,
    50% 84%, 32% 81%, 21% 76%, 13% 69%, 9% 62%
  );
}

/* Everything but the shadow of the bed, which would be darker with two of them. */
.going {
  clip-path: polygon(
    0% 0%, 100% 0%, 100% 45%, 91% 62%, 87% 69%, 79% 76%, 68% 81%, 50% 84%, 32% 81%, 21% 76%, 13% 69%, 9% 62%, 0% 45%
  );
}

.holder {
  bottom: 13px;
  width: 356px;
  height: 112px;
  border-radius: 56px;
  cursor: grab;
}

.dragging {
  cursor: grabbing;
}

.dog {
  pointer-events: none;
}

.picture,
.outline {
  position: absolute;
  inset: 0;
}

.picture {
  background-image: url('../assets/dog.webp');
  /* The place between the paws. */
  transform-origin: 50% 171px;
}

.turn {
  background-image: url('../assets/dog-turn.webp');
}

/* The dog already looks to the other side, but this picture does not. */
.turned {
  transform: scaleX(-1);
}

.outline {
  cursor: pointer;
  pointer-events: auto;
}

.standing .outline {
  clip-path: polygon(
    36px 38px, 84px 28px, 88px 88px, 250px 84px, 284px 46px, 340px 46px, 376px 66px, 376px 96px, 330px 118px,
    286px 132px, 276px 182px, 80px 182px, 84px 122px, 44px 110px
  );
}

.turning .outline {
  clip-path: polygon(
    10px 78px, 90px 24px, 200px 13px, 330px 44px, 376px 84px, 300px 150px, 240px 200px, 100px 194px, 60px 130px,
    10px 100px
  );
}

.sleeping .outline {
  clip-path: polygon(
    84px 114px, 112px 78px, 300px 72px, 346px 80px, 370px 118px, 368px 146px, 340px 143px, 328px 129px, 120px 134px,
    84px 122px
  );
}

.awake .outline {
  clip-path: polygon(
    40px 16px, 84px 24px, 104px 60px, 268px 60px, 290px 8px, 380px 8px, 392px 66px, 366px 140px, 330px 134px,
    120px 134px, 84px 122px, 44px 60px
  );
}

.holder:focus-visible,
.dog:focus-visible::after {
  outline: calc(2.5px / var(--scale, 1)) solid var(--color-accent);
  outline-offset: calc(2px / var(--scale, 1));
}

.dog:focus-visible::after {
  position: absolute;
  border-radius: 40px;
  content: '';
  inset: 24px 20px 22px;
}

.dog:is(.sleeping, .awake):focus-visible::after {
  inset: 40px 44px 52px 66px;
}

.heart {
  color: var(--color-accent);
  filter: drop-shadow(0 2px 4px color-mix(in srgb, var(--color-shadow) 60%, transparent));
  pointer-events: none;
  /* It is gone when its animation ends. */
  animation: stay 0.9s;
}

@keyframes stay {
  from {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .layer {
    transition: filter 0.16s;
  }

  .arrived {
    animation: arrive 0.6s ease-out;
  }

  .heart {
    animation: rise 1.4s ease-out both;
  }
}

@keyframes arrive {
  from {
    opacity: 0;
    translate: 0 26px;
  }
}

@keyframes rise {
  0% {
    opacity: 0;
    transform: translateY(12px) scale(0.3);
  }

  25% {
    opacity: 1;
    transform: none;
  }

  100% {
    opacity: 0;
    transform: translateY(-64px) scale(1.1);
  }
}
</style>
