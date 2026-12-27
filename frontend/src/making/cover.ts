// The book that is being made: its three boards with the design, the cloth between them, and the pages.
//
// 1 unit is 100 drawing units of a cover, so its front is 1.6 x 2.4. Everything lies on a table at height 0, with the
// outside of the cover facing up until it is turned over. The boards are joined at hinges, which close the book.
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix4, PlaneGeometry, Vector3, type Material, type Mesh,
} from 'three'
import type { Design } from '../../../shared/designs.ts'
import { coverHeight, coverWidth, type CoverPart } from '../../../shared/patterns.ts'
import { bulgeAt } from '../opening/spineArc.ts'
import { paint } from '../wheel/coinPicture.ts'
import { group, type Workshop } from './materials.ts'
import { drawBoard, drawPages, type Face } from './pictures.ts'
import { hill, hurrying, mix, part as shareOf, slowing } from './times.ts'

export const width = coverWidth / 100
export const height = coverHeight / 100
/** How thick a board is. */
export const board = 0.05
/** The gap between the boards: in the cloth, and while they are painted. */
export const joint = 0.09
export const apart = 0.3

/** What a part of the cover shows: bare cardboard, or its color with this many shapes, and the text. */
export type Stage = 'bare' | 'text' | number

interface Bending {
  mesh: Mesh<BufferGeometry, Material>
  /** The side of the mesh that faces the outside of the spine. */
  axis: 'Y' | 'Z'
  way: 1 | -1
  scale: number
  flat: BufferAttribute
}

export function buildBook(shop: Workshop, design: Design, faces: Record<CoverPart, Face>, thickness: number) {
  const { matt, mesh, flat } = shop
  const cardboard = drawBoard()
  const cloth = matt('--color-text', { side: DoubleSide, roughness: 0.95 })
  cloth.color.set(design.spine.base).multiplyScalar(0.72)
  const wide = { back: width, spine: thickness, front: width }

  /* The boards */
  function buildBoard(part: CoverPart) {
    const { canvas } = faces[part]
    const isSpine = part === 'spine'
    const strips = isSpine ? 24 : 1
    const across = wide[part]
    const side = matt('--color-board-edge')
    const body = mesh(new BoxGeometry(across, board, height, strips), side)
    body.receiveShadow = false
    const front = mesh(new PlaneGeometry(across, height, strips), shop.textured(canvas, { roughness: 0.68 }))
    front.castShadow = false
    front.position.y = -board / 2 - 0.0015
    front.quaternion.setFromRotationMatrix(
      new Matrix4().makeBasis(new Vector3(-1, 0, 0), new Vector3(0, 0, -1), new Vector3(0, -1, 0)),
    )
    const lining = flat(across, height, shop.textured(cardboard), strips)
    lining.position.y = board / 2 + 0.0015
    const paper = flat(across - (isSpine ? 0 : 0.07), height - 0.12, isSpine ? cloth : shop.paper, strips)
    paper.position.y = board / 2 + 0.004
    // The wet color behind the roller, until all of the part has it.
    const wet = mesh(new PlaneGeometry(1, height), matt(design[part].base, { roughness: 0.35 }))
    wet.castShadow = false
    wet.quaternion.copy(front.quaternion)
    wet.position.y = -board / 2 - 0.004
    const glue = flat(1, height - 0.2, matt('--color-text', { transparent: true, opacity: 0.72, roughness: 0.12 }), strips)
    glue.position.y = board / 2 + 0.008
    return { whole: group(body, front, lining, paper, wet, glue), across, body, side, front, lining, paper, wet, glue }
  }
  const boards = { back: buildBoard('back'), spine: buildBoard('spine'), front: buildBoard('front') }

  const stages: Partial<Record<CoverPart, Stage>> = {}
  function show(part: CoverPart, stage: Stage) {
    if (stages[part] === stage) return
    stages[part] = stage
    const { front, side } = boards[part]
    const { canvas, draw } = faces[part]
    if (stage === 'bare') {
      const context = canvas.getContext('2d')!
      context.setTransform(1, 0, 0, 1, 0, 0)
      context.drawImage(cardboard, 0, 0, canvas.width, canvas.height)
    } else draw(stage === 'text' ? Infinity : stage, stage === 'text')
    front.material.map!.needsUpdate = true
    side.color.set(stage === 'bare' ? paint('var(--color-board-edge)') : design[part].base)
  }

  /* The round spine */
  const bending = ([
    [boards.spine.body, 'Y', -1, 1],
    [boards.spine.front, 'Z', 1, 1],
    [boards.spine.lining, 'Z', -1, 1],
    [boards.spine.paper, 'Z', -1, 1],
    [boards.spine.glue, 'Z', -1, thickness - 0.06],
  ] as const).map(([mesh, axis, way, scale]): Bending => {
    return { mesh, axis, way, scale, flat: mesh.geometry.getAttribute('position').clone() as BufferAttribute }
  })
  // It gets darker towards its edges, like the spines on the shelf.
  const shaded = [boards.spine.body, boards.spine.front].map(({ geometry, material }) => {
    material.vertexColors = true
    const position = geometry.getAttribute('position')
    const color = new BufferAttribute(new Float32Array(position.count * 3).fill(1), 3)
    geometry.setAttribute('color', color)
    return { position, color }
  })
  let bent = 0
  /** From a flat board at 0 to a round spine at 1. Seen straight from the front, the picture on it stays as it was. */
  function bend(share: number) {
    if (share === bent) return
    bent = share
    for (const { mesh, axis, way, scale, flat } of bending) {
      const position = mesh.geometry.getAttribute('position')
      for (let i = 0; i < position.count; i++) {
        const out = way * share * bulgeAt(flat.getX(i) * scale, thickness)
        if (axis === 'Y') position.setY(i, flat.getY(i) + out)
        else position.setZ(i, flat.getZ(i) + out)
      }
      position.needsUpdate = true
      mesh.geometry.computeVertexNormals()
    }
    for (const { position, color } of shaded) {
      for (let i = 0; i < color.count; i++) {
        const light = 1 - share * 0.6 * Math.abs((position.getX(i) * 2) / thickness) ** 2.4
        color.setXYZ(i, light, light, light)
      }
      color.needsUpdate = true
    }
  }

  /* The hinges, and the cloth in them */
  const frontHinge = group(boards.front.whole)
  const spineHinge = group(boards.spine.whole, frontHinge)
  const joints = [0, 1].map(() => {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(12), 3))
    geometry.setIndex([0, 1, 2, 2, 1, 3])
    const made = mesh(geometry, cloth)
    made.frustumCulled = false
    return made
  })
  const opened = group(boards.back.whole, spineHinge, ...joints)
  const cover = group(opened)
  boards.back.whole.position.set(width / 2, board / 2, 0)
  spineHinge.position.x = -board
  /** How far the boards are apart, and how far the spine and the front are folded up, from 0 to 1. */
  function fold(gap: number, spineUp: number, frontUp: number) {
    const near = mix(gap - board, 0, spineUp)
    const far = mix(gap, board, frontUp)
    spineHinge.rotation.z = (-spineUp * Math.PI) / 2
    frontHinge.rotation.z = (-frontUp * Math.PI) / 2
    boards.spine.whole.position.set(-near - thickness / 2, board / 2, 0)
    frontHinge.position.x = -near - thickness
    boards.front.whole.position.set(-far - width / 2, board / 2, 0)
    opened.position.x = gap + thickness / 2
    spineHinge.updateMatrix()
    frontHinge.updateMatrix()
    const at = (x: number) => new Vector3(x, board / 2, 0)
    const ends = [
      [at(0), at(-near).applyMatrix4(spineHinge.matrix)],
      [
        at(-near - thickness).applyMatrix4(spineHinge.matrix),
        at(-far).applyMatrix4(frontHinge.matrix).applyMatrix4(spineHinge.matrix),
      ],
    ]
    const edge = height / 2 - 0.004
    joints.forEach(({ geometry }, i) => {
      const position = geometry.getAttribute('position')
      ends[i]!.forEach(({ x, y }, end) => {
        position.setXYZ(end * 2, x, y, edge)
        position.setXYZ(end * 2 + 1, x, y, -edge)
      })
      position.needsUpdate = true
      geometry.computeVertexNormals()
    })
  }
  /** The strip of cloth, before the boards lie on it. */
  const strip = flat(thickness + joint * 2 + 0.7, height - 0.02, cloth)

  /* The pages, whose back is round like the spine */
  const inside = thickness - board * 2
  const pageWidth = width - 0.05
  const edges = shop.textured(drawPages())
  const pages: Mesh<BufferGeometry, Material[]> = mesh(new BoxGeometry(pageWidth, inside, height - 0.1, 1, 24, 1), [
    edges, edges, shop.paper, shop.paper, edges, edges,
  ])
  const corners = pages.geometry.getAttribute('position')
  for (let i = 0; i < corners.count; i++) {
    if (corners.getX(i) < 0) corners.setX(i, corners.getX(i) - bulgeAt(corners.getY(i), thickness) + 0.012)
  }
  pages.geometry.computeVertexNormals()

  /** Where the back board has to lie, so that the closed book is in the middle. */
  const place = -(width - board) / 2 - (joint + thickness / 2)
  /** The left edge of the back board then. */
  const backEdge = place + joint + thickness / 2

  /** The pages come in from the right and drop onto the back board. */
  function movePages(time: number, from: number, drop: number) {
    pages.visible = time > from
    const arrived = slowing(shareOf(time, from, drop))
    const fallen = hurrying(shareOf(time, drop, drop + 0.22))
    const squeezed = 1 - hill(shareOf(time, drop + 0.22, drop + 0.36)) * 0.1
    pages.scale.y = squeezed
    pages.position.set(
      backEdge + pageWidth / 2 + 0.004 + (1 - arrived) * 6.5,
      board + (inside / 2) * squeezed + (1 - fallen) * 1.25,
      0,
    )
    pages.rotation.z = (1 - arrived) * -0.5
  }

  return { boards, wide, show, bend, fold, cover, joints, strip, pages, movePages, place, backEdge }
}
export type BookParts = ReturnType<typeof buildBook>
