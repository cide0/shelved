// How the user's own shelf looks, and what they buy or change about it in the shop.
import { shallowRef, watch } from 'vue'
import type { FormErrors } from '../../shared/accounts.ts'
import type { OwnShelf, ShelfType, SoldType } from '../../shared/shelf.ts'
import { buying } from './coins.ts'
import { call, json, user } from './session.ts'

/** Known as soon as the backend has said it. */
export const ownShelf = shallowRef<OwnShelf>()

/** What was just chosen in the shop. The own shelf shows it as soon as it is open. */
export type ShelfNews = 'section' | 'type' | 'color'
export const shelfNews = shallowRef<ShelfNews>()

// Somebody else may log in next.
watch(
  () => user.value?.id,
  () => (ownShelf.value = shelfNews.value = undefined),
  { flush: 'sync' },
)

/** An answer that was on its way while something changed here is out of date. */
let changes = 0
/** Call it before the request. What it returns takes over the answer. */
export function expectShelf() {
  const before = changes
  const asker = user.value?.id
  return (shelf: OwnShelf) => {
    if (changes === before && user.value?.id === asker) ownShelf.value = shelf
  }
}

export const loadOwnShelf = () => call<OwnShelf>('/shelf', undefined, expectShelf())

function show(shelf: OwnShelf) {
  changes++
  ownShelf.value = shelf
}

/** Only the answer may be lost, so what is really there is asked for after a failed request. */
async function change(request: Promise<FormErrors | undefined>) {
  const errors = await request
  if (errors) void loadOwnShelf()
  return errors
}

const buy = (path: string, fields: object) =>
  change(buying<{ shelf: OwnShelf }>(path, json('POST', fields), ({ shelf }) => show(shelf)))

/** Makes the shelf longer at its right end. */
export const buySection = () => buy('/shelf/sections', {})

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
