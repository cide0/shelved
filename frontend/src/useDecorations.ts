// The decorations of the shelf that is open, and saving where they are.
import { computed, onUnmounted, shallowRef } from 'vue'
import type { FurnishedShelf } from '../../shared/shelf.ts'
import { applyPlaces, repairDecorations, spaceWith, type DecorationPlaces } from './decorating.ts'
import { holdPlaces, ownShelf, saveDecorations } from './ownShelf.ts'
import { useSavingMoves } from './savingMoves.ts'
import type { Standing } from './standing.ts'

/** Without a friend's shelf, it is the own one. */
export function useDecorations(isVisit: boolean, items: () => Standing[]) {
  const friendShelf = shallowRef<FurnishedShelf>()
  /** Nothing until the backend has said how the shelf looks. */
  const shelf = computed<FurnishedShelf | undefined>(() => (isVisit ? friendShelf.value : ownShelf.value))
  const decorations = computed(() => shelf.value?.decorations ?? [])
  const sections = computed(() => shelf.value?.sections ?? 0)
  /** What the shelf is for the books. */
  const space = computed(() => spaceWith(sections.value, decorations.value))

  if (!isVisit) onUnmounted(() => holdPlaces(undefined))

  function show(places: DecorationPlaces) {
    const moved = applyPlaces(decorations.value, places)
    if (isVisit) friendShelf.value &&= { ...friendShelf.value, decorations: moved }
    else ownShelf.value &&= { ...ownShelf.value, decorations: moved }
  }

  /** Where the decorations with unsaved moves are for the backend. */
  const saved: DecorationPlaces = new Map()

  const { failed, save } = useSavingMoves(
    async (places: DecorationPlaces) => {
      const errors = await saveDecorations(places)
      if (!errors) for (const [id, place] of places) saved.set(id, place)
      return errors
    },
    // They go back to where they were, or close to it if something else is there now. As only the answer may have been
    // lost, this is saved too.
    (places) => {
      const back: DecorationPlaces = new Map([...places].map(([id]) => [id, saved.get(id) ?? null]))
      const others = decorations.value.filter(({ id }) => !back.has(id))
      const returning = applyPlaces(decorations.value.filter(({ id }) => back.has(id)), back)
      const free = new Map([...back, ...repairDecorations([...others, ...returning], items(), sections.value)])
      show(free)
      return free
    },
  )

  /** On the own shelf, it returns what `save` does. */
  async function move(places: DecorationPlaces, now?: boolean) {
    if (!places.size) return
    for (const { id, place } of decorations.value) if (places.has(id) && !saved.has(id)) saved.set(id, place)
    show(places)
    // The browser of a friend looks after their own ones.
    if (!isVisit) return save(places, now)
  }

  return {
    friendShelf,
    shelf,
    decorations,
    sections,
    space,
    failed,
    move,
    /** None of them stands where a book is. */
    repair: () => move(repairDecorations(decorations.value, items(), sections.value)),
  }
}
