// The dog of the shelf that is open, and saving where its bed is.
import { computed, type Ref } from 'vue'
import type { Dog } from '../../shared/dog.ts'
import type { FurnishedShelf } from '../../shared/shelf.ts'
import { ownShelf, saveDog } from './ownShelf.ts'
import { useSavingMoves } from './savingMoves.ts'

/** There is only one, so it needs no id of its own. */
const only = 0

export function useDog(shelf: Ref<FurnishedShelf | undefined>) {
  const { failed, save } = useSavingMoves<Dog>((dogs) => saveDog(dogs.get(only)!))
  return {
    /** Only if it is there. */
    dog: computed(() => (shelf.value?.dog?.away ? undefined : (shelf.value?.dog ?? undefined))),
    failed,
    /** Only for the own shelf. It returns what `save` does. */
    move(dog: Dog, now?: boolean) {
      ownShelf.value = { ...ownShelf.value!, dog }
      return save(new Map([[only, dog]]), now)
    },
  }
}
