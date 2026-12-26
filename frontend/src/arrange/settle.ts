// The whole shelf after a change: every book that has lost its support falls until it stands, leans or
// lies again. No book floats.
import { bayAt, bayWith, type Pose } from '../../../shared/shelf.ts'
import { corners, isLying, isNear, isStraight, lowestCorner, overlaps, type Item } from './geometry.ts'
import { closest, place } from './place.ts'
import { gap, neighbors, spaceBelow, type Moves } from './space.ts'
import { edgeOf, isBalanced, supportOf, tipOver } from './support.ts'
import { fall, levelsBelow, placeTilted } from './tilted.ts'

/** A copy of a book that can be moved while everything is still falling. */
interface Piece<T> extends Item {
  item: T
}

/**
 * Applies the moves, lets everything fall that has no support any longer, and returns all moves
 * together. `held` is a book that is still in the user's hand and must not fall yet.
 */
export function settle<T extends Item>(
  items: readonly T[],
  sections: number,
  moves: Moves<T> = new Map(),
  held?: T,
): Moves<T> {
  const pieces = items.map((item): Piece<T> => {
    const { width, height } = item
    return { item, width, height, pose: moves.get(item) ?? item.pose }
  })
  // Books only fall where something has moved. A long shelf has many compartments in which everything is at rest.
  const known = new Map(pieces.map((piece) => [piece, piece.item.pose]))
  const busy = new Set<number>()
  const findBusy = () => {
    for (const [piece, pose] of known) {
      if (piece.pose === pose) continue
      busy.add(bayAt(pose)).add(bayAt(piece.pose))
      known.set(piece, piece.pose)
    }
  }
  findBusy()
  for (let round = 0; round < 20; round++) {
    let changed = false
    const fromBelow = [...pieces].sort((a, b) => b.pose.y - a.pose.y)
    for (const piece of fromBelow) {
      if (piece.item === held || (moves.size && !busy.has(bayAt(piece.pose)))) continue
      let moved = isStraight(piece.pose.angle) && settleStraight(piece, pieces, sections, held)
      if (!isStraight(piece.pose.angle)) moved = settleTilted(piece, pieces, sections) || moved
      if (moved) findBusy()
      changed ||= moved
    }
    if (!changed) break
  }
  return new Map(pieces.filter(({ item, pose }) => pose !== item.pose).map(({ item, pose }) => [item, pose]))
}

/** Moves the other pieces and returns the new pose of this one. */
function moveOthers<T extends Item>(piece: T, moves: Moves<T> | undefined): Pose | undefined {
  for (const [other, pose] of moves ?? []) if (other !== piece) other.pose = pose
  return moves?.get(piece)
}

/** Returns whether anything has changed. */
function settleStraight<T>(piece: Piece<T>, pieces: Piece<T>[], sections: number, held: T | undefined): boolean {
  const bay = bayAt(piece.pose)
  const shapes = neighbors(pieces, piece, bay).map(({ shape }) => shape)
  const space = spaceBelow(piece, piece.pose, bay, shapes)
  const falls = space > 0.5
  if (falls) piece.pose = { ...piece.pose, y: piece.pose.y + space }

  const support = supportOf(corners(piece, piece.pose), bay, shapes)
  if (!support || isBalanced(piece.pose, support)) return falls
  const { side, edge } = edgeOf(piece.pose, support)
  const next = isLying(piece.pose.angle)
    ? (tipOver(piece, piece.pose, bay, shapes) ?? moveOthers(piece, besideOrClosest()))
    : moveOthers(piece, nextToOrOnto())
  if (!next) return falls
  piece.pose = next

  // What lay on it is now in its way.
  const shape = corners(piece, next)
  for (const other of pieces) {
    if (other === piece || other.item === held || bayAt(other.pose) !== bayAt(next)) continue
    if (!overlaps(corners(other, other.pose), shape)) continue
    const moves = place(other, other.pose, pieces, sections) ?? closest(other, other.pose, pieces, sections, 12)
    other.pose = moveOthers(other, moves) ?? other.pose
  }
  return true

  /** Only takes moves after which the book stays where it is. */
  function steady(moves: Moves<Piece<T>> | undefined) {
    const pose = moves?.get(piece)
    if (!pose) return
    const bay = bayAt(pose)
    const shapes = neighbors(pieces, piece, bay).map(({ item, shape }) => {
      const moved = moves!.get(item)
      return moved ? corners(item, moved) : shape
    })
    return isBalanced(pose, supportOf(corners(piece, pose), bay, shapes)) ? moves : undefined
  }

  function closestSteady() {
    return steady(closest(piece, piece.pose, pieces, sections, 12))
  }

  /** A standing book that hangs over too far drops down beside the books below it, or moves fully onto them. */
  function nextToOrOnto() {
    const at = (x: number) => steady(place(piece, { ...piece.pose, x }, pieces, sections))
    return (
      at(edge + side * (piece.width / 2 + gap + 1)) ??
      at(edge - side * 2) ??
      closestSteady() ??
      closest(piece, piece.pose, pieces, sections, 12)
    )
  }

  /** A lying book that can't tip over goes to the board next to the books below it. */
  function besideOrClosest() {
    const x = edge + side * (piece.height / 2 + gap)
    const y = bayWith(bay).board - piece.width / 2
    return (
      steady(place(piece, { ...piece.pose, x, y }, pieces, sections)) ??
      closestSteady() ??
      closest(piece, { ...piece.pose, angle: 0 }, pieces, sections, 12)
    )
  }
}

/** Returns whether anything has changed. */
function settleTilted<T>(piece: Piece<T>, pieces: Piece<T>[], sections: number): boolean {
  const start = piece.pose
  const bay = bayAt(start)
  const others = neighbors(pieces, piece, bay)
  const shapes = others.map(({ shape }) => shape)
  if (isBalanced(start, supportOf(corners(piece, start), bay, shapes, 1))) return false

  let pose = start
  const [x, y] = lowestCorner(corners(piece, start))
  const [level] = levelsBelow(x, y, bay, others, 1.5)
  if (Math.abs(level! - y) > 0.5) {
    pose = { ...start, y: start.y + level! - y }
    const shape = corners(piece, pose)
    if (shapes.some((other) => isNear(shape, other, 1))) {
      const moves = placeTilted(piece, start, bay, others, start.x) ?? closest(piece, { ...start, angle: 0 }, pieces, sections)
      pose = moveOthers(piece, moves) ?? start
    }
  }
  if (!isStraight(pose.angle)) pose = fall(piece, pose, bay, neighbors(pieces, piece, bay))
  const flat = pose.angle > 0 ? 90 : -90
  if (!isStraight(pose.angle) && Math.abs(flat - pose.angle) < 25) {
    // It is almost flat: make a little room, so that it really lies flat.
    pose = moveOthers(piece, place(piece, { ...pose, angle: flat }, pieces, sections)) ?? pose
  }
  const moved = Math.abs(pose.angle - start.angle) + Math.abs(pose.x - start.x) + Math.abs(pose.y - start.y)
  if (moved <= 0.05) return false
  piece.pose = pose
  return true
}
