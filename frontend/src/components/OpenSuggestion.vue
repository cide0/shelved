<script setup lang="ts">
// A recommended book that is taken out of the list. It is the very book from the shelf of a friend, but as natural as in
// the list, or one that can only be turned. That one is there at once with what the list knows, and the rest follows.
import { computed, shallowRef } from 'vue'
import { heightFor, noOwnDetails, type Book } from '../../../shared/books.ts'
import type { Suggestion, SuggestionDetails } from '../../../shared/recommendations.ts'
import { useBorrowing, type BorrowingHere } from '../borrowing.ts'
import { loadDetails } from '../recommendations.ts'
import { standAt } from '../standing.ts'
import OpenBook from './OpenBook.vue'

const { suggestion, tile, onShelf } = defineProps<{
  suggestion: Suggestion
  /** The picture of its cover in the list. */
  tile: HTMLElement
  byKeyboard: boolean
  /** Its tile leaves the list, so it doesn't go back there. */
  gone: boolean
  /** The book as it is on the shelf of the friend, and what can be borrowed there. */
  onShelf?: { book: Book; borrowing: BorrowingHere }
}>()
const emit = defineEmits<{ close: [] }>()

const details = shallowRef<SuggestionDetails>()
if (!onShelf) void loadDetails(suggestion, (found) => (details.value = found))

/** The picture in the list is already there most of the time. Then the book has the right shape from the start. */
function measured() {
  const { naturalWidth: width = 0, naturalHeight: height = 0 } = tile.querySelector('img') ?? {}
  return width && height ? { width, height } : null
}
const known = suggestion.coverSize ?? measured()
/** It stays the same when the cover is found later, so that the book doesn't get thicker at once. */
const height = heightFor(known ?? { width: 2, height: 3 })

/** Without a cover, the book stays as plain as in the list. */
const plain = { spineColor: 'var(--color-surface-hover)', textColor: 'var(--color-text)' }
/** Most of the time, the list already knows them. */
const colors = computed(() => {
  if (suggestion.colors) return suggestion.colors
  const { coverUrl, spineColor, textColor } = details.value ?? {}
  return coverUrl ? { spineColor: spineColor!, textColor: textColor! } : plain
})

/** Only on the shelf does it have the cover that the friend has chosen, and the foil while they are reading it. */
const natural = (book: Book): Book => ({
  ...book,
  ...(!book.coverUrl && plain),
  cover: undefined,
  reading: book.reading === 'now' ? null : book.reading,
})

const book = computed<Book>(() => {
  if (onShelf) return natural(onShelf.book)
  const { title, author, isbn, pages, googleId, coverUrl } = suggestion
  return {
    ...noOwnDetails,
    // It is in no database.
    id: 0,
    title,
    author,
    isbn,
    pages,
    googleId,
    coverUrl: coverUrl ?? details.value?.coverUrl ?? null,
    coverSize: known ?? details.value?.coverSize ?? null,
    ...colors.value,
    height,
    pose: null,
  }
})
// It has no place here, so the pose is never used.
const item = computed(() => standAt(book.value, { x: 0, y: 0, angle: 0 }))
const borrowing = onShelf?.borrowing ?? useBorrowing()
</script>

<template>
  <Teleport to="body">
    <OpenBook v-bind="{ item, tile, byKeyboard, suggestion, details, borrowing, gone }" read-only @close="emit('close')" />
  </Teleport>
</template>
