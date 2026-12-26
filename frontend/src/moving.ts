// Moving and tilting a book with the mouse or a finger, until it is let go.
import { computed, onMounted, onUnmounted, shallowRef, watch } from 'vue'
import type { Pose } from '../../shared/shelf.ts'
import { normalAngle } from './arrange/geometry.ts'
import { closest, place, turn } from './arrange/place.ts'
import { settle } from './arrange/settle.ts'
import type { Moves } from './arrange/space.ts'
import type ZoomArea from './components/ZoomArea.vue'
import type { OnScreen } from './shelf.ts'
import type { Standing } from './standing.ts'

type Zoom = InstanceType<typeof ZoomArea>

export interface Held {
  item: Standing
  /** Tilted with the handle, and not carried around. */
  turning: boolean
  /** Where it is in the user's hand. */
  pose: Pose
  /** What would move if it was let go now. Nothing yet if the user has not moved it. */
  moves?: Moves<Standing>
}

/** This close to the edge of the shelf's part of the screen, the view moves along. */
const edge = 48

export function onScreen(area: Zoom): OnScreen {
  const { left, top } = area.edges()
  const { x, y, scale } = area.view!
  return { left: left + x, top: top + y, scale }
}

export function useMoving(
  area: () => Zoom | null,
  items: () => Standing[],
  /** How many sections the shelf has. */
  sections: () => number,
  /** The user has let a book go. */
  done: (moves: Moves<Standing>) => void,
) {
  const held = shallowRef<Held>()
  let pointer: PointerEvent
  let update: () => void

  function start(event: PointerEvent, state: Held, onMove: () => void) {
    held.value = state
    pointer = event
    update = onMove
  }

  function carry(item: Standing, event: PointerEvent) {
    const toShelf = (event: PointerEvent) => {
      const { left, top, scale } = onScreen(area()!)
      return { x: (event.clientX - left) / scale, y: (event.clientY - top) / scale }
    }
    const { pose } = item
    const from = toShelf(event)
    const isStill = () => Math.hypot(pointer.clientX - event.clientX, pointer.clientY - event.clientY) <= 4
    start(event, { item, turning: false, pose }, () => {
      if (!held.value!.moves && isStill()) return
      const to = toShelf(pointer)
      const next = { ...pose, x: pose.x + to.x - from.x, y: pose.y + to.y - from.y }
      // Back where it was, nothing changes.
      const isBack = Math.hypot(next.x - pose.x, next.y - pose.y) < 14
      const moves = isBack
        ? new Map()
        : settle(
            items(),
            sections(),
            place(item, next, items(), sections()) ?? closest(item, next, items(), sections(), 6),
          )
      held.value = { item, turning: false, pose: next, moves }
    })
    if (event.pointerType !== 'mouse') area()!.comeCloser(event)
    requestAnimationFrame(followEdge)
  }

  function tilt(item: Standing, event: PointerEvent) {
    const { pose } = item
    const { left, top, scale } = onScreen(area()!)
    const angleOf = ({ clientX, clientY }: PointerEvent) =>
      (Math.atan2(clientY - top - pose.y * scale, clientX - left - pose.x * scale) * 180) / Math.PI
    start(event, { item, turning: true, pose }, () => {
      const angle = normalAngle(pose.angle + angleOf(pointer) - angleOf(event))
      const straight = [0, 90, -90, 180, -180].find((other) => Math.abs(angle - other) < 4)
      const turned = turn(item, straight ?? angle, items(), sections())
      if (!turned) return
      // It only falls after it is let go.
      const moves = settle(items(), sections(), turned, item)
      held.value = { item, turning: true, pose: moves.get(item) ?? pose, moves }
    })
  }

  let last = 0
  function followEdge(now: number) {
    if (!held.value || held.value.turning) return
    const time = Math.min(40, now - last)
    last = now
    if (held.value.moves) {
      const { left, top, width, height } = area()!.edges()
      const speed = (at: number, size: number) =>
        Math.min(1, Math.max(0, edge - at) / edge) - Math.min(1, Math.max(0, at - size + edge) / edge)
      const step = 0.55 * time
      const x = speed(pointer.clientX - left, width) * step
      const y = speed(pointer.clientY - top, height) * step
      if (x || y) area()!.moveBy(x, y)
    }
    requestAnimationFrame(followEdge)
  }

  function letGo() {
    const { turning, moves } = held.value!
    held.value = undefined
    if (moves) done(turning ? settle(items(), sections(), moves) : moves)
  }

  const isPointer = (event: PointerEvent) => held.value && event.pointerId === pointer.pointerId
  const cancel = () => (held.value = undefined)

  // The mouse and the fingers also count beside the shelf.
  const listeners: [string, (event: PointerEvent) => void, boolean?][] = [
    // A new first finger: the one before got lost. Before anybody else can use it.
    ['pointerdown', (event) => event.isPrimary && cancel(), true],
    [
      'pointermove',
      (event) => {
        if (!isPointer(event)) return
        pointer = event
        update()
      },
    ],
    ['pointerup', (event) => isPointer(event) && letGo()],
    ['pointercancel', (event) => isPointer(event) && cancel()],
  ]
  onMounted(() => {
    for (const [name, listener, capture] of listeners) {
      window.addEventListener(name, listener as EventListener, capture)
    }
  })
  onUnmounted(() => {
    cancel()
    for (const [name, listener, capture] of listeners) {
      window.removeEventListener(name, listener as EventListener, capture)
    }
  })

  // The view moves below the finger.
  watch(
    () => area()?.view,
    () => held.value && !held.value.turning && update(),
    { flush: 'sync' },
  )

  return {
    held,
    /** Lets the pointer carry a book, starting where it is now. */
    carry,
    /** Lets the pointer tilt a book with the handle. */
    tilt,
    follow: (event: PointerEvent) => {
      pointer = event
      update()
    },
    cancel,
    /** Where a book is drawn: also what is not decided yet. */
    poseOf: (item: Standing): Pose =>
      held.value?.item === item ? held.value.pose : (held.value?.moves?.get(item) ?? item.pose),
    /** Where the book in the user's hand would land. */
    landing: computed(() => {
      const { item, turning, moves } = held.value ?? {}
      return item && moves && !turning ? { item, pose: moves.get(item) ?? item.pose } : undefined
    }),
  }
}
