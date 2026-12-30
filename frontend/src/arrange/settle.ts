// The whole shelf after a change: every book that has lost its support falls until it stands, leans or
// lies again. No book floats.
import { bayOnShelf, type Pose } from '../../../shared/shelf.ts'
import { bounds, corners, isLying, isNear, isStraight, lowestCorner, overlaps, tolerance, type Item } from './geometry.ts'
import { closest, place } from './place.ts'
import { gap, neighbors, spaceBelow, stretchAt, type Moves, type Space, type Stretch } from './space.ts'
import { edgeOf, isBalanced, supportOf, tipOver } from './support.ts'
import { fall, levelsBelow, needsDecoration, placeTilted } from './tilted.ts'

/** Books once stopped this much further away from the post on their left. */
const oldSpace = 10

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
  space: Space,
  moves: Moves<T> = new Map(),
  held?: T,
): Moves<T> {
  const pieces = items.map((item): Piece<T> => {
    const { width, height } = item
    return { item, width, height, pose: moves.get(item) ?? item.pose }
  })
  // Books only fall where something has moved. A long shelf has many compartments in which everything is at rest.
  const known = new Map(pieces.map((piece) => [piece, piece.item.pose]))
  const busy = new Set<Stretch>()
  const findBusy = () => {
    for (const [piece, pose] of known) {
      if (piece.pose === pose) continue
      busy.add(stretchAt(space, pose)).add(stretchAt(space, piece.pose))
      known.set(piece, piece.pose)
    }
  }
  findBusy()
  for (let round = 0; round < 20; round++) {
    let changed = false
    const fromBelow = [...pieces].sort((a, b) => b.pose.y - a.pose.y)
    for (const piece of fromBelow) {
      if (piece.item === held || (moves.size && !busy.has(stretchAt(space, piece.pose)))) continue
      let moved = isStraight(piece.pose.angle) && settleStraight(piece, pieces, space, held)
      if (!isStraight(piece.pose.angle)) moved = settleTilted(piece, pieces, space) || moved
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
function settleStraight<T>(piece: Piece<T>, pieces: Piece<T>[], space: Space, held: T | undefined): boolean {
  const bay = stretchAt(space, piece.pose)
  const shapes = neighbors(pieces, piece, bay, space).map(({ shape }) => shape)
  const below = spaceBelow(piece, piece.pose, bay, shapes)
  const falls = below > 0.5
  if (falls) piece.pose = { ...piece.pose, y: piece.pose.y + below }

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
    if (other === piece || other.item === held || stretchAt(space, other.pose) !== stretchAt(space, next)) continue
    if (!overlaps(corners(other, other.pose), shape)) continue
    const moves = place(other, other.pose, pieces, space) ?? closest(other, other.pose, pieces, space, 12)
    other.pose = moveOthers(other, moves) ?? other.pose
  }
  return true

  /** Only takes moves after which the book stays where it is. */
  function steady(moves: Moves<Piece<T>> | undefined) {
    const pose = moves?.get(piece)
    if (!pose) return
    const bay = stretchAt(space, pose)
    const shapes = neighbors(pieces, piece, bay, space).map(({ item, shape }) => {
      const moved = moves!.get(item)
      return moved ? corners(item, moved) : shape
    })
    return isBalanced(pose, supportOf(corners(piece, pose), bay, shapes)) ? moves : undefined
  }

  /** What falls does not get past a decoration in its compartment. */
  function placeNear(pose: Pose) {
    const isHere = bayOnShelf(pose, space) === bay.bay
    return steady(place(piece, pose, pieces, space, isHere ? bay : undefined))
  }

  function closestSteady() {
    return steady(closest(piece, piece.pose, pieces, space, 12))
  }

  /** A standing book that hangs over too far drops down beside the books below it, or moves fully onto them. */
  function nextToOrOnto() {
    const at = (x: number) => placeNear({ ...piece.pose, x })
    return (
      at(edge + side * (piece.width / 2 + gap + 1)) ??
      at(edge - side * 2) ??
      closestSteady() ??
      closest(piece, piece.pose, pieces, space, 12)
    )
  }

  /** A lying book that can't tip over goes to the board next to the books below it. */
  function besideOrClosest() {
    const x = edge + side * (piece.height / 2 + gap)
    const y = bay.board - piece.width / 2
    return (
      placeNear({ ...piece.pose, x, y }) ??
      closestSteady() ??
      closest(piece, { ...piece.pose, angle: 0 }, pieces, space, 12)
    )
  }
}

/**
 * Returns whether anything has changed. A book that was saved when it leaned on the old end of its compartment stays
 * like that until it is moved.
 */
function settleTilted<T extends Item>(piece: Piece<T>, pieces: Piece<T>[], space: Space): boolean {
  const start = piece.pose
  const bay = stretchAt(space, start)
  const oldLeft = bay.left + oldSpace
  const isUnmoved = start === piece.item.pose
  const isOld = isUnmoved && !bay.isLeftSoft && Math.abs(bounds(corners(piece, start)).left - oldLeft) < 0.5
  const walls = isOld ? { ...bay, left: oldLeft } : bay
  const others = neighbors(pieces, piece, bay, space)
  const shapes = others.map(({ shape }) => shape)
  const [x, y] = lowestCorner(corners(piece, start))
  const flat = start.angle > 0 ? 90 : -90
  const side = Math.sign(flat - start.angle)
  const support = supportOf(corners(piece, start), bay, shapes, 1)
  // It can't stand on its lowest corner alone, not even with its middle exactly above it. Something else has to hold it
  // on the side to which it falls.
  const isHeld = support && (side > 0 ? support.right - x : x - support.left) > tolerance
  if (isHeld && isBalanced(start, support)) return false

  let pose = start
  const [level] = levelsBelow(x, y, bay, others, 1.5)
  if (Math.abs(level! - y) > 0.5) {
    pose = { ...start, y: start.y + level! - y }
    const shape = corners(piece, pose)
    if (shapes.some((other) => isNear(shape, other, 1))) {
      const moves = placeTilted(piece, start, bay, others, start.x) ?? closest(piece, { ...start, angle: 0 }, pieces, space)
      pose = moveOthers(piece, moves) ?? start
    }
  }
  if (!isStraight(pose.angle)) pose = fall(piece, pose, walls, neighbors(pieces, piece, bay, space))
  if (!isStraight(pose.angle) && Math.abs(flat - pose.angle) < 25) {
    // It is almost flat: make a little room, so that it really lies flat.
    pose = moveOthers(piece, place(piece, { ...pose, angle: flat }, pieces, space)) ?? pose
  }
  if (!isStraight(pose.angle) && needsDecoration(piece, pose, walls, neighbors(pieces, piece, bay, space))) {
    // Nothing leans against a decoration. It lies down next to it, or stands up if there is no room for that.
    const moves =
      place(piece, { ...pose, angle: flat }, pieces, space) ??
      place(piece, { ...pose, angle: 0 }, pieces, space) ??
      closest(piece, { ...pose, angle: 0 }, pieces, space, 12)
    pose = moveOthers(piece, moves) ?? pose
  }
  const moved = Math.abs(pose.angle - start.angle) + Math.abs(pose.x - start.x) + Math.abs(pose.y - start.y)
  if (moved <= 0.05) return false
  piece.pose = pose
  return true
}
