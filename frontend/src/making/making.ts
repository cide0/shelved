// The animation of a cover that is being made, about 8 seconds long, as in a bindery: the three boards are cut, rolled
// with color and stamped with the design. Cloth joins them, the pages are glued in, the spine bends round and the cover
// closes. The original is design/cover-maker/making.js.
//
// Everything on the screen only depends on the time, so any moment can be shown, and the animation can be skipped or
// watched again. This file loads three.js, so it is only imported when a cover is made.
import {
  CircleGeometry, Color, DirectionalLight, DoubleSide, Euler, HemisphereLight, InstancedMesh, MeshBasicMaterial, Object3D,
  PCFSoftShadowMap, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer,
} from 'three'
import type { Design } from '../../../shared/designs.ts'
import type { CoverPart } from '../../../shared/patterns.ts'
import type { CoveredBook } from '../designs/designing.ts'
import { isCalm } from '../device.ts'
import { paint } from '../wheel/coinPicture.ts'
import { apart, board, buildBook, joint, type Stage } from './cover.ts'
import { group, openWorkshop, type Point } from './materials.ts'
import { prepareFaces, type Face } from './pictures.ts'
import { play, silence, type Sound } from './sounds.ts'
import { clamp, hill, hurrying, lengths, mix, part as shareOf, slowing, smooth, stepAt, timesOf, type Times } from './times.ts'
import { buildBrush, buildKnife, buildRoller, buildStamps } from './tools.ts'

const degrees = Math.PI / 180

export interface MakingEvents {
  /** What is happening now, or nothing. */
  step: (text: string) => void
  /** Whether the book is finished and can be turned. */
  ready: (isReady: boolean) => void
  /** The animation can't go on. Everything of it is already gone. */
  failed: () => void
}
export interface Making {
  /** Shows the finished book at once. */
  skip: () => void
  again: () => void
  stop: () => void
}

/** Starts the animation on a canvas that fills its parent. Fails when the browser can't show it. */
export async function makeBook(canvas: HTMLCanvasElement, design: Design, book: CoveredBook, events: MakingEvents): Promise<Making> {
  const faces = await prepareFaces(design, book)
  return start(canvas, design, faces, book.spine / 100, events)
}

/** How the camera moves: what it looks at, the width and height that have to fit, and its angles in degrees. */
interface Shot {
  at: number
  look: Point
  width: number
  height: number
  up: number
  side: number
}

function shotsOf({ roll, stamps, join, flip, glue, lower, close, show }: Times, thickness: number): Shot[] {
  // Thicker books than the one of the design need more room, and lie further to the left when they are open.
  const more = Math.max(0, thickness - 0.4)
  const open = -more / 2
  const shot = (at: number, look: Point, width: number, height: number, up: number, side = 0): Shot => ({ at, look, width, height, up, side })
  return [
    shot(0, [0, 0, -0.1], 4.5 + more, 3.4, 60),
    shot(roll, [0, 0, 0], 4.8 + more, 3.4, 56),
    shot(stamps, [0, 0.05, 0], 4.5 + more, 3.2, 54),
    shot(join, [0, 0.05, 0], 4.5 + more, 3.2, 52),
    shot(flip + 0.25, [0, 1.3, 0], 5.1 + more, 5.9, 42),
    shot(glue + 0.1, [-0.95 + open, 0.2, 0], 4.6 + more, 3.6, 44),
    shot(lower, [-0.9 + open, 0.3, 0], 4.6 + more, 3.6, 42),
    shot(close + 0.55, [0, 0.5, 0], 3.6 + more, 3.2, 32, -10),
    shot(show + 1, [0, 2, 0], 2.7, 3.7, 4),
  ]
}

function start(canvas: HTMLCanvasElement, design: Design, faces: Record<CoverPart, Face>, thickness: number, events: MakingEvents): Making {
  const host = canvas.parentElement!
  // Without WebGL, this fails.
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  const shop = openWorkshop()
  const listening = new AbortController()
  const observer = new ResizeObserver(() => attempt(fit))
  let frame = 0
  let isOver = false

  function stop() {
    if (isOver) return
    isOver = true
    cancelAnimationFrame(frame)
    observer.disconnect()
    listening.abort()
    silence()
    shop.close()
    renderer.dispose()
    // A page can only have a few of them, and the browser may keep them for a while.
    renderer.forceContextLoss()
  }
  function attempt(action: () => void) {
    if (isOver) return
    try {
      action()
    } catch (error) {
      console.error(error)
      stop()
      events.failed()
    }
  }

  const times = timesOf(Math.max(design.front.items.length, design.spine.items.length, design.back.items.length))
  const shots = shotsOf(times, thickness)
  const scene = new Scene()
  const camera = new PerspectiveCamera(32, 1, 0.1, 60)
  /** Where the animation is, in seconds. */
  let time = 0
  let isReady: boolean | undefined
  /** How the user has turned the finished book. */
  const turned = { x: 0, y: 0 }
  /** Every sound with its time, and which one is next. */
  let sounds: [at: number, sound: Sound][] = []
  let next = 0
  let draw = () => {}
  /** How much further away the camera is than usual. */
  let distance = 1

  function fit() {
    const { width, height } = host.getBoundingClientRect()
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    // The words and buttons are at the bottom, so everything is a little higher. On phones that are held sideways, they
    // need more of the screen.
    const isLow = height <= 500
    distance = isLow ? 1.15 : 1
    camera.setViewOffset(width, height, 0, height * (isLow ? 0.13 : 0.085), width, height)
    draw()
  }

  /** Builds everything, and returns what draws the current moment. */
  function furnish() {
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = PCFSoftShadowMap
    scene.background = new Color(getComputedStyle(host).backgroundColor)
    const white = paint('var(--color-text)')
    const sky = new HemisphereLight(white, paint('var(--color-light-below)'), 1.8)
    const sun = new DirectionalLight(paint('var(--color-light-warm)'), 1.9)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.radius = 5
    sun.shadow.bias = -0.0006
    sun.shadow.normalBias = 0.012
    Object.assign(sun.shadow.camera, { left: -4.6, right: 4.6, top: 4.6, bottom: -4.6, near: 1, far: 18 })
    shop.keep(sun)
    /** Shines on the finished book. */
    const lamp = new DirectionalLight(white, 0)
    lamp.position.set(-2, 3.4, 7)
    lamp.target.position.set(0, 2, 0)
    scene.add(sky, sun, sun.target, lamp, lamp.target)

    const parts = buildBook(shop, design, faces, thickness)
    const moveKnife = buildKnife(shop, scene, times, thickness)
    const moveRoller = buildRoller(shop, scene, times, design, parts)
    const { stamps, move: moveStamps } = buildStamps(shop, scene, times, design, faces, parts.wide)
    const moveBrush = buildBrush(shop, scene, times, parts, thickness)
    sounds = soundsOf(stamps.map(({ at }) => at + lengths.press))
    scene.add(parts.strip)

    // The finished book turns around its middle.
    const held = group(parts.cover, parts.pages)
    held.position.y = -thickness / 2
    const whole = group(held)
    scene.add(whole)
    const moveSparks = buildSparks()

    const look = new Vector3()
    function aim(shake: number) {
      const now = Math.min(time, times.end)
      const after = shots.findIndex(({ at }) => at > now)
      // The last one after all others.
      const to = shots.at(after)!
      const from = after < 0 ? to : shots[after - 1]!
      const share = from === to ? 1 : smooth(shareOf(now, from.at, to.at))
      const between = (what: 'width' | 'height' | 'up' | 'side') => mix(from[what], to[what], share)
      look.set(...from.look).lerp(new Vector3(...to.look), share)
      const half = Math.tan((camera.fov / 2) * degrees)
      const far = (Math.max(between('height') / (2 * half), between('width') / (2 * half * camera.aspect)) + 0.6) * distance
      // On upright phones, it looks from further above.
      const angle = between('up')
      const up = (camera.aspect < 0.8 && angle > 25 ? Math.min(74, angle + 14) : angle) * degrees
      const side = between('side') * degrees
      camera.position.set(Math.sin(side) * Math.cos(up), Math.sin(up), Math.cos(side) * Math.cos(up)).multiplyScalar(far).add(look)
      camera.lookAt(look)
      camera.position.y += shake
      sun.target.position.copy(look)
      sun.position.set(look.x - 2.6, look.y + 7, look.z + 2.4)
    }

    return () => {
      const { spread, label, join, flip, glue, lower, close, show } = times
      moveKnife(time)

      const isFull = moveRoller(time)
      for (const part of ['back', 'spine', 'front'] as const) {
        let stage: Stage = isFull[part] ? 0 : 'bare'
        for (const stamp of stamps) if (stamp.part === part && time >= stamp.at + lengths.press) stage = stamp.stage
        parts.show(part, time > label + 0.5 ? 'text' : stage)
        parts.boards[part].paper.visible = time >= flip
      }
      moveStamps(time)

      // The boards move apart, onto the cloth, and are turned over with it.
      const gap =
        time < join
          ? mix(0, apart, slowing(shareOf(time, spread, spread + 0.28)))
          : mix(apart, joint, smooth(shareOf(time, join + 0.2, join + 0.46)))
      const flipped = smooth(shareOf(time, flip, flip + 0.62))
      const spineUp = smooth(shareOf(time, close, close + 0.38))
      const falling = shareOf(time, close + 0.12, close + 0.62)
      parts.fold(gap, spineUp, hurrying(falling) * 0.35 + smooth(falling) * 0.65)
      parts.bend(spineUp)
      parts.cover.rotation.z = Math.PI * (1 - flipped)
      parts.cover.position.set(
        mix(0, parts.place, smooth(shareOf(time, flip + 0.35, glue + 0.1))),
        board * (1 - flipped) + hill(flipped) * 1.75 + hill(shareOf(time, join + 0.03, join + 0.3)) * 0.1,
        0,
      )
      for (const cloth of parts.joints) cloth.visible = time >= join + 0.46
      parts.strip.visible = time > join - 0.08 && time < flip + 0.04
      parts.strip.position.set(0, 0.004, mix(9, 0, slowing(shareOf(time, join - 0.08, join + 0.24))))
      moveBrush(time)
      parts.movePages(time, glue + 0.08, lower)

      // The finished book rises, turns once and stays a little on one side.
      const risen = shareOf(time, show, show + 1.15)
      const eased = slowing(risen)
      const floating = risen === 1 ? Math.sin((time - show - 1.15) * 1.6) * 0.03 : 0
      whole.position.set(0, mix(thickness / 2, 2.05, eased) + floating, mix(0, 0.2, eased))
      whole.rotation.set(0, 0, 0)
      if (eased > 0) {
        whole.quaternion
          .setFromEuler(new Euler(0.04 + turned.x, eased * Math.PI * 2 + 0.5 * eased + turned.y, 0, 'XYZ'))
          .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), (eased * Math.PI) / 2))
      }
      lamp.intensity = smooth(shareOf(time, show, show + 0.8)) * 1.5
      moveSparks(shareOf(time, show + 0.4, show + 1.75))

      aim(isCalm() ? 0 : shakeOf(stamps.map(({ at }) => at + lengths.press)))
      renderer.render(scene, camera)
    }
  }

  /** The table shakes when something hits it. */
  function shakeOf(stamped: number[]): number {
    const { lower, close, spread } = times
    const hits: [at: number, size: number][] = [
      ...stamped.map((at): [number, number] => [at, 0.012]),
      [lower + 0.22, 0.012],
      [close + 0.62, 0.025],
      [spread, 0.006],
    ]
    return hits.reduce((sum, [at, size]) => {
      const since = time - at
      return since > 0 && since < 0.25 ? sum + Math.sin(since * 70) * size * (1 - since / 0.25) : sum
    }, 0)
  }

  /** Around the finished book. */
  function buildSparks() {
    const count = 90
    const look = shop.keep(new MeshBasicMaterial({ side: DoubleSide }))
    const sparks = shop.keep(new InstancedMesh(shop.keep(new CircleGeometry(0.03, 5)), look, count))
    sparks.frustumCulled = false
    const colors = ['--color-gold-bright', '--color-gold-shine', '--color-accent', undefined, '--color-text'].map(
      (color) => new Color(color ? paint(`var(${color})`) : design.front.base),
    )
    const all = Array.from({ length: count }, (_, i) => {
      sparks.setColorAt(i, colors[i % colors.length]!)
      const random = Math.random
      return { way: random() * Math.PI * 2, speed: random(), depth: random(), turnX: random(), turnY: random(), size: random() }
    })
    scene.add(sparks)
    const spark = new Object3D()
    return (share: number) => {
      sparks.visible = share > 0 && share < 1
      if (!sparks.visible) return
      all.forEach(({ way, speed, depth, turnX, turnY, size }, i) => {
        const far = 0.5 + slowing(share) * (0.8 + speed * 1.5)
        spark.position.set(Math.cos(way) * far, 2.05 + Math.sin(way) * far - share * share * 0.8, -0.6 + depth * 1.6)
        spark.rotation.set(turnX * 9 + share * 7, turnY * 9 + share * 9, size * 6)
        spark.scale.setScalar((1 - share) * (0.5 + size) * 1.4)
        spark.updateMatrix()
        sparks.setMatrixAt(i, spark.matrix)
      })
      sparks.instanceMatrix.needsUpdate = true
    }
  }

  function soundsOf(stamped: number[]): [at: number, sound: Sound][] {
    const { firstCut, secondCut, spread, roll, join, flip, glue, lower, close, show } = times
    const all: [at: number, sound: Sound][] = [
      [firstCut, 'cut'],
      [secondCut, 'cut'],
      [spread, 'land'],
      [roll, 'roll'],
      ...stamped.map((at): [number, Sound] => [at - 0.01, 'stamp']),
      [join, 'slide'],
      [join + 0.3, 'land'],
      [flip, 'slide'],
      [flip + 0.6, 'land'],
      [glue, 'glue'],
      [lower + 0.2, 'land'],
      [close, 'slide'],
      [close + 0.61, 'thud'],
      [show + 0.25, 'done'],
    ]
    return all.sort(([a], [b]) => a - b)
  }

  function report() {
    events.step(stepAt(times, time))
    if (isReady === time >= times.ready) return
    isReady = time >= times.ready
    events.ready(isReady)
  }
  function goTo(moment: number) {
    time = moment
    next = sounds.findIndex(([at]) => at >= moment)
    if (next < 0) next = sounds.length
    report()
    draw()
  }

  let last: number | undefined
  function tick(now: number) {
    // Also after the page was in the background, it goes on where it was.
    const passed = Math.min(0.05, Math.max(0, now - (last ?? now)) / 1000)
    last = now
    time += passed
    for (; next < sounds.length && sounds[next]![0] <= time; next++) play(sounds[next]![1])
    // A book that was let go stands up again.
    if (!drag) turned.x *= 1 - passed * 1.5
    report()
    draw()
    frame = requestAnimationFrame((now) => attempt(() => tick(now)))
  }

  /* Turning the finished book */
  let drag: { pointer: number; x: number; y: number; from: { x: number; y: number } } | undefined
  const on = <Type extends keyof HTMLElementEventMap>(type: Type, listener: (event: HTMLElementEventMap[Type]) => void) =>
    canvas.addEventListener(type, listener, { signal: listening.signal })
  on('pointerdown', ({ pointerId, clientX, clientY, button }) => {
    if (!isReady || drag || button) return
    drag = { pointer: pointerId, x: clientX, y: clientY, from: { ...turned } }
    canvas.setPointerCapture(pointerId)
  })
  on('pointermove', ({ pointerId, clientX, clientY }) => {
    if (pointerId !== drag?.pointer) return
    turned.y = drag.from.y + (clientX - drag.x) * 0.01
    turned.x = clamp(drag.from.x + (clientY - drag.y) * 0.008, -1.2, 1.2)
  })
  const letGo = ({ pointerId }: PointerEvent) => {
    if (pointerId === drag?.pointer) drag = undefined
  }
  on('pointerup', letGo)
  on('pointercancel', letGo)
  // The browser needs the graphics card for something else.
  canvas.addEventListener('webglcontextlost', () => attempt(() => { throw new Error('The graphics are gone.') }), { signal: listening.signal })

  try {
    draw = furnish()
    fit()
    // Without big movements, only the finished book is shown.
    goTo(isCalm() ? times.end : 0)
  } catch (error) {
    stop()
    throw error
  }
  observer.observe(host)
  frame = requestAnimationFrame((now) => attempt(() => tick(now)))

  return {
    // The book may already be rising.
    skip: () => attempt(() => time < times.show && goTo(times.show)),
    again: () =>
      attempt(() => {
        drag = undefined
        turned.x = turned.y = 0
        goTo(0)
      }),
    stop,
  }
}
