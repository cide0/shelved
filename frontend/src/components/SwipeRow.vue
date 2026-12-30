<script setup lang="ts">
// A row of a list that can be dragged sideways on phones, like the songs in a music app. A colored field next to it
// says what will happen. Everything that a drag does also has to be somewhere else, as not everybody can drag.
import { shallowRef, useTemplateRef, watch } from 'vue'
import { isCalm, isPhone } from '../device.ts'

export type SwipeAction = {
  /** One or two short words. */
  text: string
  /** The path of an icon that is 24 pixels wide and drawn with lines. */
  icon: string
  /** The color once letting go does it. "plain" is for taking something back, "danger" for removing. */
  color: 'accent' | 'plain' | 'danger'
  /** If it returns a promise of true, the row leaves the list. It waits where it is, and only goes back otherwise. */
  leaves?: boolean
  run: () => unknown
}

const { left, right } = defineProps<{
  /** What dragging in this direction does. Without it, the row hardly moves. */
  left?: SwipeAction
  right?: SwipeAction
}>()

const row = useTemplateRef('row')
const mover = useTemplateRef('mover')
const label = useTemplateRef('label')

/** How far the finger has to go, in pixels. Exactly as far as the text of the field and the space around it are wide. */
let threshold = 88

/** Pressed, but it is not clear yet if the finger drags the row or scrolls the list. */
let start: PointerEvent | undefined
/** The finger that drags, where it started to, and how far it has moved since. */
let drag: { pointerId: number; from: number; moved: number } | undefined
/** Where the row is now. */
let x = 0
/** Until the next press. A click that comes after a drag is not meant for the row. */
let wasDragged = false

/** As long as the row is not back in its place. */
const isMoving = shallowRef(false)
/** What the field shows. It stays the same while the row goes back, although something else is possible by then. */
const shown = shallowRef<{ side: 'left' | 'right'; action: SwipeAction }>()
const isArmed = shallowRef(false)

/** Only fingers drag. A mouse can use the menu of the row more easily. */
const canDrag = ({ pointerType, isPrimary }: PointerEvent) => isPrimary && pointerType !== 'mouse' && isPhone()

function press(event: PointerEvent) {
  // A second finger changes nothing.
  if (!event.isPrimary) return
  wasDragged = false
  start = canDrag(event) && !isMoving.value ? event : undefined
}

function move(event: PointerEvent) {
  if (start?.pointerId === event.pointerId) {
    const [across, down] = [event.clientX - start.clientX, event.clientY - start.clientY].map(Math.abs) as [number, number]
    if (Math.max(across, down) < 8) return
    start = undefined
    if (down >= across) return
    row.value!.setPointerCapture(event.pointerId)
    // From here, so that the row does not jump.
    drag = { pointerId: event.pointerId, from: event.clientX, moved: 0 }
    isMoving.value = wasDragged = true
  } else if (drag?.pointerId === event.pointerId) {
    drag.moved = event.clientX - drag.from
    follow(drag.moved)
  }
}

// Only once the field is there, it is known how wide its text is.
watch(
  shown,
  () => {
    threshold = label.value?.offsetWidth || 88
    if (drag) follow(drag.moved)
  },
  { flush: 'post' },
)

function follow(moved: number) {
  const side = moved > 0 ? 'right' : 'left'
  const action = side === 'right' ? right : left
  const distance = Math.abs(moved)
  if (shown.value?.side !== side) {
    shown.value = action && { side, action }
    isArmed.value = false
    // It goes on as soon as the field is there, still before anything is drawn.
    if (action) return
  }
  // Nobody holds a finger completely still, so it takes a little more to get back below the threshold.
  const arms = Boolean(shown.value) && distance >= threshold - (isArmed.value ? 8 : 0)
  if (arms && !isArmed.value) navigator.vibrate?.(10)
  isArmed.value = arms

  let way = 8 * (1 - Math.exp(-distance / 50))
  if (shown.value) way = distance > threshold ? threshold + (distance - threshold) / 2 : distance
  x = Math.sign(moved) * way
  mover.value!.style.transform = `translateX(${x}px)`
}

async function letGo({ pointerId }: PointerEvent) {
  if (start?.pointerId === pointerId) start = undefined
  if (drag?.pointerId !== pointerId) return
  drag = undefined
  // In the meantime, something else may be possible than what the field says.
  const now = shown.value?.side === 'right' ? right : left
  if (isArmed.value && now?.text === shown.value!.action.text) {
    const result = now.run()
    if (now.leaves && (await result)) return
  }
  void goBack()
}

function cancel({ pointerId }: PointerEvent) {
  if (start?.pointerId === pointerId) start = undefined
  if (drag?.pointerId !== pointerId) return
  drag = undefined
  void goBack()
}

async function goBack() {
  // The list may have been closed in the meantime.
  if (!mover.value) return
  const from = x
  x = 0
  mover.value.style.transform = ''
  if (from && !isCalm()) {
    const steps = [{ transform: `translateX(${from}px)` }, { transform: 'none' }]
    // It is also over when the row disappears.
    await mover.value.animate(steps, { duration: 300, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }).finished.catch(() => {})
  }
  isMoving.value = isArmed.value = false
  shown.value = undefined
}

/** Clicks of the keyboard have no detail. */
function skipClick(event: MouseEvent) {
  if (!wasDragged || !event.detail) return
  event.stopPropagation()
  event.preventDefault()
}
</script>

<template>
  <div
    ref="row"
    class="swipe"
    :class="{ moving: isMoving }"
    @pointerdown="press"
    @pointermove="move"
    @pointerup="letGo"
    @pointercancel="cancel"
    @click.capture="skipClick"
  >
    <div ref="mover" class="mover">
      <slot />
      <div v-if="shown" class="field" :class="[shown.side, shown.action.color, { armed: isArmed }]" aria-hidden="true">
        <span ref="label" class="action">
          <svg viewBox="0 0 24 24" width="24" height="24"><path :d="shown.action.icon" /></svg>
          {{ shown.action.text }}
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Cuts off the field like the row. */
.moving {
  overflow: clip;
  border-radius: 12px;
}

.mover {
  position: relative;
}

.moving .mover {
  will-change: transform;
}

/* As wide as the row, and next to it. */
.field {
  position: absolute;
  display: flex;
  width: 100%;
  border-radius: 12px;
  background: var(--color-surface-hover);
  color: var(--color-text-muted);
  inset-block: 0;
  transition:
    background-color 0.12s,
    color 0.12s;
}

.right {
  right: 100%;
  justify-content: flex-end;
}

.left {
  left: 100%;
}

.action {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  /* The same space between every text and the row, however long the text is. */
  padding-inline: 19.5px;
  font-size: 0.8125rem;
  font-weight: 700;
  gap: 6px;
  line-height: 1.1;
  white-space: nowrap;
}

svg {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
  transition: scale 0.12s;
}

.armed svg {
  scale: 1.2;
}

.armed.accent {
  background: var(--color-accent);
  color: var(--color-on-accent);
}

.armed.plain {
  background: var(--color-text-muted);
  color: var(--color-background);
}

.armed.danger {
  background: var(--color-danger);
  color: var(--color-background);
}

/* The browser only scrolls up and down here, and leaves the other direction to the row. */
@media (hover: none) and (pointer: coarse) {
  .swipe {
    touch-action: pan-y;
  }
}

@media (prefers-reduced-motion: reduce) {
  .field,
  svg {
    transition: none;
  }
}
</style>
