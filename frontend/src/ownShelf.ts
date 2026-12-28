// How the user's own shelf looks, and what they buy or change about it in the shop.
import { shallowRef, watch } from 'vue'
import type { FormErrors } from '../../shared/accounts.ts'
import type { DecorationKind, DecorationPlace, MovedDecoration } from '../../shared/decorations.ts'
import { bedPlace, type Dog, type DogPlace } from '../../shared/dog.ts'
import { bayAt, topBay, withoutExtension, type Extension, type OwnShelf, type Pose, type ShelfType, type SoldType } from '../../shared/shelf.ts'
import { buying } from './coins.ts'
import { movesSaved } from './savingMoves.ts'
import { call, json, user } from './session.ts'

/** Known as soon as the backend has said it. */
export const ownShelf = shallowRef<OwnShelf>()

/**
 * What was just chosen in the shop, the compartment of a new small shelf, or the id of a decoration to place. The dog is placed again if it was put away. The
 * own shelf shows it as soon as it is open.
 */
export type ShelfNews = 'section' | 'type' | 'color' | 'dog' | { top: number } | { decoration: number }
export const shelfNews = shallowRef<ShelfNews>()

// Somebody else may log in next.
watch(
  () => user.value?.id,
  () => (ownShelf.value = shelfNews.value = undefined),
  { flush: 'sync' },
)

/** Each one shows the new places, saves them after the older ones, and returns what is wrong. */
interface OpenShelf {
  moveDecorations: (places: Map<number, DecorationPlace | null>, now: boolean) => Promise<FormErrors | undefined>
  moveDog: (dog: Dog, now: boolean) => Promise<FormErrors | undefined>
  /** Where the books are. */
  poses: () => Pose[]
}
const openShelf = shallowRef<OpenShelf>()
/**
 * Call it when the own shelf shows its decorations and the dog, and with nothing when it is closed. In between, it knows
 * best where they are, as the last moves may not be saved yet.
 */
export const holdPlaces = (open: OpenShelf | undefined) => void (openShelf.value = open)

function takeOver(shelf: OwnShelf) {
  const here = new Map(ownShelf.value?.decorations.map((decoration) => [decoration.id, decoration]))
  const decorations = shelf.decorations.map((decoration) => (openShelf.value && here.get(decoration.id)) || decoration)
  // The name of the dog is never waiting to be saved.
  const dogHere = openShelf.value && ownShelf.value?.dog
  const dog = dogHere && shelf.dog ? { ...shelf.dog, x: bedPlace(dogHere.x, shelf.sections), away: dogHere.away } : dogHere || shelf.dog
  ownShelf.value = { ...shelf, decorations, dog }
}

/** An answer that was on its way while something changed here is out of date. */
let changes = 0
/** Call it before the request. What it returns takes over the answer. */
export function expectShelf() {
  const before = changes
  const asker = user.value?.id
  return (shelf: OwnShelf) => {
    if (changes === before && user.value?.id === asker) takeOver(shelf)
  }
}

export const loadOwnShelf = () => call<OwnShelf>('/shelf', undefined, expectShelf())

function show(shelf: OwnShelf) {
  changes++
  takeOver(shelf)
}

/**
 * Only the answer may be lost, so what is really there is asked for after a failed request. It may also have been refused
 * because the shelf is smaller now, as an extension was put away in another window.
 */
export async function change(request: Promise<FormErrors | undefined>) {
  const errors = await request
  if (errors) void loadOwnShelf()
  return errors
}

const buy = (path: string, fields: object) =>
  change(buying<{ shelf: OwnShelf }>(path, json('POST', fields), ({ shelf }) => show(shelf)))

/** Makes the shelf longer at its right end. */
export const buySection = () => buy('/shelf/sections', {})

/** Puts a small shelf on top, and hands over the number of its compartment. */
export const buyTop = (use: (bay: number) => void) =>
  change(
    buying<{ shelf: OwnShelf }>('/shelf/tops', json('POST', {}), ({ shelf }) => {
      const bay = showTop(shelf)
      if (bay !== undefined) use(bay)
    }),
  )

/** Returns the number of the compartment of a new small shelf. */
function showTop(shelf: OwnShelf): number | undefined {
  const before = ownShelf.value?.tops ?? []
  show(shelf)
  const row = shelf.tops.findIndex((length, row) => length !== before[row])
  if (row >= 0) return topBay(row, shelf.tops[row]! - 1)
}

/**
 * Why no extension of this kind can be put away right now, if that is known here. On the shelf of a friend, nobody knows
 * where the own books are, so the backend has to say it then.
 */
export function whyInUse(kind: Extension): string | undefined {
  if (!ownShelf.value) return
  const poses = openShelf.value?.poses() ?? []
  const places = ownShelf.value.decorations.flatMap(({ place }) => place ?? [])
  const left = withoutExtension(kind, ownShelf.value, new Set([...poses.map(bayAt), ...places.map(({ bay }) => bay)]))
  if (typeof left === 'string') return left
}

const moveExtension = (kind: Extension, away: boolean, use: (shelf: OwnShelf) => void) =>
  change(call(`/shelf/${kind}s`, json('PUT', { away }), use))

/** The backend checks if it is empty, so it first has to know where everything is. */
export const putExtensionAway = async (kind: Extension) => (await movesSaved()) ?? moveExtension(kind, true, show)

/** Puts one back for free, and hands over what is new. */
export const placeExtension = (kind: Extension, use: (news: ShelfNews) => void) =>
  moveExtension(kind, false, (shelf) => {
    const top = showTop(shelf)
    use(kind === 'section' || top === undefined ? 'section' : { top })
  })

/** The dog and its bed are on the shelf right away. */
export const buyDog = () => buy('/shelf/dog', {})

/** Hands over the id of the new decoration, which is put away at first. */
export const buyDecoration = (kind: DecorationKind, use: (id: number) => void) =>
  change(
    buying<{ shelf: OwnShelf }>('/shelf/decorations', json('POST', { kind }), ({ shelf }) => {
      show(shelf)
      use(shelf.decorations.at(-1)!.id)
    }),
  )

/** Like for the books, it also arrives if the page is closed right after a move. */
export const saveDecorations = (places: Map<number, DecorationPlace | null>) => {
  const moved: MovedDecoration[] = [...places].map(([id, place]) => ({ id, place }))
  return call('/shelf/decorations', { ...json('PUT', moved), keepalive: true })
}

export const saveDog = ({ x, away }: DogPlace) => call('/shelf/dog', { ...json('PUT', { x, away }), keepalive: true })

/** For when the own shelf is not open. It is shown at once, and taken back if it can't be saved. */
async function changePlaces(fields: Partial<OwnShelf>, send: () => Promise<FormErrors | undefined>) {
  const old = ownShelf.value!
  changes++
  const shown = (ownShelf.value = { ...old, ...fields })
  await movesSaved()
  const errors = await send()
  if (errors) {
    if (ownShelf.value === shown) ownShelf.value = old
    // Only the answer may be lost.
    void loadOwnShelf()
  }
  return errors
}

/** Puts a decoration away from the shop, which can be open on any shelf. If that fails, it stands there again. */
export async function putDecorationAway(id: number): Promise<FormErrors | undefined> {
  const places = new Map([[id, null]])
  if (openShelf.value) return openShelf.value.moveDecorations(places, true)
  const decorations = ownShelf.value!.decorations.map((one) => (one.id === id ? { ...one, place: null } : one))
  return changePlaces({ decorations }, () => saveDecorations(places))
}

/** The same for the dog and its bed. */
export async function putDogAway(): Promise<FormErrors | undefined> {
  const dog = { ...ownShelf.value!.dog!, away: true }
  if (!openShelf.value) return changePlaces({ dog }, () => saveDog(dog))
  const { moveDog } = openShelf.value
  const errors = await moveDog(dog, true)
  // The open shelf would keep trying to put it away.
  const now = ownShelf.value?.dog
  if (errors && now?.away) void moveDog({ ...now, away: false }, false)
  return errors
}

/** Without a text, it has no name anymore. */
export const nameDog = (name: string) => change(call('/shelf/dog/name', json('PUT', { name }), show))

/** A bought type is in use at once. */
export const buyType = (type: SoldType) => buy('/shelf/types', { type })

/** Switches to a type that the user has. */
export const changeType = (type: ShelfType) => change(call('/shelf/type', json('PUT', { type }), show))

/** Shows the new color at once, and the old one again if it can't be saved. */
export async function changeColor(color: string): Promise<FormErrors | undefined> {
  const old = ownShelf.value!
  show({ ...old, color })
  const errors = await call('/shelf/color', json('PUT', { color }), show)
  if (errors && ownShelf.value) show({ ...ownShelf.value, color: old.color })
  return errors
}
