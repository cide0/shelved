// The quotes and notes of a book that is taken off the shelf.
import { ref, shallowRef } from 'vue'
import { byPage, type Entries, type Entry, type EntryForm, type EntryKind } from '../../../shared/entries.ts'
import { byName } from '../../../shared/friends.ts'
import { deleteEntry, loadEntries, saveEntry, saveLike } from '../entries.ts'
import { user } from '../session.ts'

export function useEntries(book: number) {
  const entries = shallowRef<Entries>()
  const failed = ref(false)

  async function load() {
    failed.value = false
    failed.value = Boolean(await loadEntries(book, (loaded) => (entries.value = loaded)))
  }
  void load()

  /** Takes an entry out and puts the new version of it in. */
  function replace(kind: EntryKind, id: number | undefined, ...saved: Entry[]) {
    const list = `${kind}s` as const
    const others = entries.value![list].filter((entry) => entry.id !== id)
    entries.value = { ...entries.value!, [list]: [...others, ...saved].sort(byPage) }
  }

  const isLiked = (id: number) =>
    Boolean(entries.value!.quotes.find((quote) => quote.id === id)?.likes.some((person) => person.id === user.value?.id))

  function showLike(id: number, on: boolean) {
    const { id: own, username, picture } = user.value!
    const quotes = entries.value!.quotes.map((quote) => {
      if (quote.id !== id) return quote
      const others = quote.likes.filter((person) => person.id !== own)
      return { ...quote, likes: on ? [...others, { id: own, username, picture }].sort(byName) : others }
    })
    entries.value = { ...entries.value!, quotes }
  }

  /** The quotes whose like is just being saved. */
  const saving = new Set<number>()

  /** The heart changes at once. One request follows the other, so that the last click always counts. */
  async function like(id: number) {
    let saved = isLiked(id)
    showLike(id, !saved)
    if (saving.has(id)) return
    saving.add(id)
    while (isLiked(id) !== saved) {
      const wanted = !saved
      if (await saveLike(book, id, wanted)) {
        // Not after a logout, which also refuses it.
        if (user.value) showLike(id, saved)
        break
      }
      saved = wanted
    }
    saving.delete(id)
  }

  return {
    entries,
    like,
    /** Whether the last try to load them did not work. */
    failed,
    load,
    /** Without an `id`, it is a new one. Hands over what was saved. */
    save: (kind: EntryKind, id: number | undefined, form: EntryForm, use: (saved: Entry) => void) =>
      saveEntry(book, kind, id, form, (saved) => {
        replace(kind, id, saved)
        use(saved)
      }),
    async remove(kind: EntryKind, id: number) {
      const errors = await deleteEntry(book, kind, id)
      if (!errors) replace(kind, id)
      return errors
    },
  }
}
