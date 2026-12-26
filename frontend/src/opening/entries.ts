// The quotes and notes of a book that is taken off the shelf.
import { ref, shallowRef } from 'vue'
import { byPage, type Entries, type Entry, type EntryForm, type EntryKind } from '../../../shared/entries.ts'
import { deleteEntry, loadEntries, saveEntry } from '../entries.ts'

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

  return {
    entries,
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
