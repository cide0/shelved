// The tools that make a cover. Each of them is built once, and shows itself as it is at any moment.
import {
  BoxGeometry, CapsuleGeometry, CylinderGeometry, ExtrudeGeometry, Shape, SphereGeometry, Vector2, type Scene,
} from 'three'
import { spineShift, type Design } from '../../../shared/designs.ts'
import { contrast, type CoverPart } from '../../../shared/patterns.ts'
import { reachOf } from '../designs/reach.ts'
import { apart, board, height, width, type BookParts } from './cover.ts'
import { group, type Workshop } from './materials.ts'
import type { Face } from './pictures.ts'
import { clamp, hill, hurrying, lengths, mix, part as shareOf, slowing, smooth, type Times } from './times.ts'

const parts: CoverPart[] = ['back', 'spine', 'front']
const degrees = Math.PI / 180

/** Cuts the board into three along the ruler. */
export function buildKnife({ matt, mesh, box, flat, steel, handle }: Workshop, scene: Scene, times: Times, thickness: number) {
  const ruler = box(0.2, 0.025, 3, steel)
  const outline = [[0, 0], [0.1, 0.26], [0.1, 0.5], [-0.04, 0.5], [-0.04, 0.08]] as const
  const blade = mesh(
    new ExtrudeGeometry(new Shape(outline.map(([x, y]) => new Vector2(x, y))), { depth: 0.014, bevelEnabled: false }),
    steel,
  )
  blade.rotation.y = -Math.PI / 2
  blade.position.x = 0.007
  const grip = mesh(new CapsuleGeometry(0.085, 0.85, 8, 20), handle)
  grip.position.set(0, 0.92, 0.03)
  grip.scale.x = 0.7
  const collar = box(0.09, 0.12, 0.17, steel)
  collar.position.set(0, 0.48, 0.03)
  const tilted = group(blade, grip, collar)
  tilted.rotation.x = 0.62
  const knife = group(tilted)
  const dark = matt('--color-board-cut')
  const cuts = [-thickness / 2, thickness / 2].map((x) => ({ x, slit: flat(0.018, 1, dark) }))
  scene.add(ruler, knife, ...cuts.map(({ slit }) => slit))

  return (time: number) => {
    const { firstCut, secondCut, spread } = times
    const cut = [shareOf(time, firstCut, firstCut + lengths.cut), shareOf(time, secondCut, secondCut + lengths.cut)] as const
    const between = firstCut + lengths.cut + 0.01
    const isSecond = time > between
    cuts.forEach(({ x, slit }, i) => {
      const share = cut[i]!
      slit.visible = share > 0 && time < spread
      slit.scale.y = Math.max(0.001, share * (height + 0.004))
      slit.position.set(x, board + 0.004, (-height + share * height) / 2)
    })
    knife.visible = ruler.visible = time < spread + 0.3
    const away = hurrying(shareOf(time, spread - 0.02, spread + 0.28)) + 1 - slowing(shareOf(time, 0, 0.28))
    const hop = isSecond ? smooth(shareOf(time, between, secondCut)) : 0
    const x = mix(cuts[0]!.x, cuts[1]!.x, hop)
    ruler.position.set(x - 0.13, board + 0.0125 + hill(hop) * 0.15 + away * 1.6, -away * 5)
    knife.position.set(
      x + away * 4.5,
      board - 0.02 + hill(hop) * 0.5 + away * 2,
      isSecond && cut[1] === 0 ? mix(height / 2, -height / 2, hop) : -height / 2 + cut[isSecond ? 1 : 0] * height,
    )
    knife.rotation.z = -away * 0.5
  }
}

/** Where a part starts while the boards are apart. */
const leftOf = (part: CoverPart, { spine }: Record<CoverPart, number>) =>
  ({ back: -spine / 2 - apart - width, spine: -spine / 2, front: spine / 2 + apart })[part]

/** Rolls the base colors on. It takes the color of the part that it is on. */
export function buildRoller(shop: Workshop, scene: Scene, times: Times, design: Design, { boards, wide }: BookParts) {
  const { matt, mesh, box, rod, steel, handle } = shop
  const radius = 0.17
  const rubber = matt('--color-board', { roughness: 0.35 })
  const drum = mesh(new CylinderGeometry(radius, radius, height + 0.22, 40), rubber)
  // They show that it turns.
  const marks = [0, 1, 2].map((i) => {
    const mark = box(0.012, height + 0.225, 0.02, matt('--color-background', { transparent: true, opacity: 0.14 }))
    mark.position.set(Math.cos(i * 2.09) * radius, 0, Math.sin(i * 2.09) * radius)
    mark.castShadow = false
    return mark
  })
  const wheel = group(drum, ...marks)
  const axle = group(wheel)
  axle.rotation.x = Math.PI / 2
  const end = height / 2 + 0.2
  const roller = group(
    axle,
    rod([0, 0, -end], [0, 0, end], 0.03, steel),
    rod([0, 0, end], [-0.42, 0.42, end], 0.028, steel),
    rod([0, 0, -end], [-0.42, 0.42, -end], 0.028, steel),
    rod([-0.42, 0.42, -end], [-0.42, 0.42, end], 0.028, steel),
    rod([-0.42, 0.42, 0], [-0.7, 0.7, 0], 0.04, steel),
    rod([-0.7, 0.7, 0], [-1.3, 1.3, 0], 0.085, handle),
  )
  scene.add(roller)
  const half = width + wide.spine / 2 + apart

  /** Returns which parts have all of their color. */
  return (time: number): Record<CoverPart, boolean> => {
    const start = times.roll + 0.05
    const rolled = shareOf(time, start, start + lengths.roll)
    const x = mix(-half - 0.15, half + 0.15, (smooth(rolled) + rolled) / 2)
    const coming = 1 - slowing(shareOf(time, times.roll - 0.25, start))
    const going = hurrying(shareOf(time, start + lengths.roll, times.roll + lengths.roll + 0.3))
    roller.visible = time > times.roll - 0.25 && time < times.roll + lengths.roll + 0.3
    roller.position.set(x - coming * 3 + going * 3.4, board + radius + 0.004 + (coming + going) * 1.5, 0)
    wheel.rotation.y = -(x + half * 2) / radius
    const edge = wide.spine / 2 + apart / 2
    rubber.color.set(design[x < -edge ? 'back' : x < edge ? 'spine' : 'front'].base)
    const isFull = { back: false, spine: false, front: false }
    for (const part of parts) {
      const { wet, across } = boards[part]
      const done = time > times.roll ? clamp((x - leftOf(part, wide)) / across) : 0
      isFull[part] = done === 1
      wet.visible = done > 0 && done < 1
      if (!wet.visible) continue
      wet.scale.x = done * across
      wet.position.x = (across - done * across) / 2
    }
    return isFull
  }
}

/** One stamp for each shape, and one for each text. */
export function buildStamps(shop: Workshop, scene: Scene, times: Times, design: Design, faces: Record<CoverPart, Face>, wide: BookParts['wide']) {
  const { matt, mesh, box, beech, handle } = shop
  const later = { back: 0, spine: 0.07, front: 0.14 }

  interface Place {
    /** Its middle and its size in drawing units. */
    x: number
    y: number
    width: number
    height: number
    angle: number
  }
  function build(part: CoverPart, stage: number | 'text', place: Place, color: string) {
    const [across, down] = [clamp(place.width / 100, 0.16, 1.9), clamp(place.height / 100, 0.16, 1.9)]
    const smaller = Math.min(across, down)
    const tall = clamp(smaller * 0.45, 0.14, 0.3)
    const round = clamp(smaller * 0.24, 0.05, 0.13)
    const foot = box(across, 0.035, down, matt(color, { roughness: 0.4 }))
    foot.position.y = 0.018
    const block = mesh(new BoxGeometry(across + 0.03, tall, down + 0.03), beech)
    block.position.y = 0.035 + tall / 2
    const neck = mesh(new CylinderGeometry(round * 0.55, round * 0.8, 0.26, 20), beech)
    neck.position.y = 0.035 + tall + 0.12
    const knob = mesh(new SphereGeometry(round, 24, 16), handle)
    knob.position.y = 0.035 + tall + 0.26 + round * 0.5
    const whole = group(foot, block, neck, knob)
    whole.rotation.y = -place.angle * degrees
    whole.visible = false
    scene.add(whole)
    const start = stage === 'text' ? times.label + 0.05 : times.stamps + (stage - 1) * lengths.stamp
    const x = leftOf(part, wide) + place.x / 100
    return { whole, part, stage, x, z: place.y / 100 - height / 2, at: start + later[part] }
  }

  const stamps = parts.flatMap((part) => {
    const { base, items } = design[part]
    const shift = part === 'spine' ? spineShift(wide.spine * 100) : 0
    const all = items.map((item, i) => {
      const reach = reachOf(item.id)
      const angle = item.r * degrees
      // The middle of the drawing, which is not always the one that it turns around.
      const x = (reach.x + reach.width / 2) * item.s
      const y = (reach.y + reach.height / 2) * item.s
      const place = {
        x: item.x + shift + x * Math.cos(angle) - y * Math.sin(angle),
        y: item.y + x * Math.sin(angle) + y * Math.cos(angle),
        width: reach.width * item.s,
        height: reach.height * item.s,
        angle: item.r,
      }
      return build(part, i + 1, place, contrast(item.a, base) > 1.1 ? item.a : item.b)
    })
    const box = faces[part].lettering?.box
    if (!box) return all
    const place = { ...box, x: box.x + box.width / 2, y: box.y + box.height / 2, angle: 0 }
    return [...all, build(part, 'text', place, '--color-stamp')]
  })

  return {
    stamps,
    move(time: number) {
      const up = 0.22
      const { press } = lengths
      for (const { whole, x, z, at } of stamps) {
        const since = time - at
        whole.visible = since > 0 && since < press + up
        if (!whole.visible) continue
        const high =
          since < press ? 1 - (since / press) ** 2
          : since < press + 0.05 ? 0
          : slowing((since - press - 0.05) / (up - 0.05)) * 0.9
        whole.position.set(x, board + 0.006 + high * 1.7, z + high * 0.5)
        const size = Math.min(1, 0.3 + since / 0.07, (press + up - since) / 0.07)
        const isPressed = since > press - 0.01 && since < press + 0.06
        whole.scale.set(size, size * (isPressed ? 0.88 : 1), size)
      }
    },
  }
}

/** Spreads the glue on the spine and the back board. */
export function buildBrush(shop: Workshop, scene: Scene, times: Times, { boards, place, backEdge }: BookParts, thickness: number) {
  const { matt, mesh, box, steel, beech } = shop
  const hair = box(0.34, 0.26, 0.09, matt('--color-bristles'))
  hair.position.y = 0.13
  const band = box(0.36, 0.12, 0.11, steel)
  band.position.y = 0.31
  const grip = mesh(new CapsuleGeometry(0.06, 0.75, 8, 16), beech)
  grip.position.y = 0.78
  const tilted = group(hair, band, grip)
  tilted.rotation.set(0.35, 0, -0.35)
  const brush = group(tilted)
  scene.add(brush)
  boards.front.glue.visible = false
  const wetParts = [
    { glue: boards.back.glue, left: backEdge + 0.06, across: width - 0.16, middle: backEdge + width / 2 },
    { glue: boards.spine.glue, left: place - thickness / 2 + 0.03, across: thickness - 0.06, middle: place },
  ]

  return (time: number) => {
    const { glue: start, lower } = times
    const done = shareOf(time, start, start + 0.38)
    const x = mix(backEdge + width - 0.1, place - thickness / 2 + 0.05, smooth(done))
    const coming = 1 - slowing(shareOf(time, start - 0.25, start))
    const going = hurrying(shareOf(time, start + 0.38, lower + 0.12))
    brush.visible = time > start - 0.25 && time < lower + 0.12
    brush.position.set(
      x + coming * 0.8 - going * 4,
      board + 0.01 + (coming + going) * 1.6,
      Math.sin(done * 15) * 0.85 + coming * 5 + going * 1.6,
    )
    brush.rotation.x = Math.cos(done * 15) * 0.3
    for (const { glue, left, across, middle } of wetParts) {
      const share = clamp((left + across - x) / across)
      glue.visible = done > 0 && share > 0
      glue.scale.x = Math.max(0.001, share * across)
      glue.position.x = left + across - (share * across) / 2 - middle
    }
  }
}
