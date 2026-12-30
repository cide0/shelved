<script setup lang="ts">
// All books on a shelf as a list, in which one can be found by its title or author and opened.
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import type { Book } from '../../../shared/books.ts'
import type { Person } from '../../../shared/friends.ts'
import { isPhone } from '../device.ts'
import { matches, wordsOf } from '../matching.ts'
import AppOverlay from './AppOverlay.vue'
import BesideTitle from './BesideTitle.vue'
import BookFilters, { type BookFilter } from './BookFilters.vue'
import InputField from './InputField.vue'
import LazyCover from './LazyCover.vue'
import LoanNote from './LoanNote.vue'
import ReadingNote from './ReadingNote.vue'
import SearchIcon from './SearchIcon.vue'

const { friend, books } = defineProps<{
  /** Whose shelf it is. Without a friend, it is the user's own one. */
  friend?: Person
  /** All on the shelf. */
  books: Book[]
}>()
const emit = defineEmits<{
  close: []
  /** A book should be taken off the shelf. */
  open: [book: Book, byKeyboard: boolean]
}>()

/** Upper and lower case only matter between titles that are the same otherwise, and "Part 2" is before "Part 10". */
const { compare } = new Intl.Collator('en', { numeric: true })
const sorted = computed(() => [...books].sort((a, b) => compare(a.title, b.title) || compare(a.author, b.author)))

const search = ref('')
const filter = ref<BookFilter>('all')
function passes({ reading, timesRead, owned, loan }: Book) {
  if (filter.value === 'wanted') return reading === 'wanted'
  if (filter.value === 'read') return timesRead > 0
  // A borrowed book belongs to somebody else.
  return filter.value === 'all' || (owned && loan?.kind !== 'borrowed')
}
const found = computed(() => {
  const words = wordsOf(search.value)
  return sorted.value.filter((book) => passes(book) && matches(book, words))
})
const emptyText = computed(() => {
  if (found.value.length) return ''
  if (books.length) return 'No matching books'
  return friend ? `${friend.username} has no books here yet.` : 'Your shelf is still empty. Add a book with the plus button.'
})

/** For screen readers. Without a match, the empty text already says it, so it is not said twice. */
const countText = computed(() => {
  const count = found.value.length
  return count ? `${count} ${count === 1 ? 'book' : 'books'}` : ''
})

/** A full shelf would make a phone wait for all of its rows, so more of them only follow while the user scrolls. */
const rowsAtOnce = 30
const limit = ref(rowsAtOnce)
const shown = computed(() => found.value.slice(0, limit.value))
/** Lies over the last rows as long as there are more, so that these are there before the user has reached the end. */
const more = useTemplateRef('more')
const observer = new IntersectionObserver((entries) => {
  if (entries.some(({ isIntersecting }) => isIntersecting)) limit.value += rowsAtOnce
})
// It only tells when something changes, so it has to look again after each time.
watch(
  [more, shown],
  () => {
    observer.disconnect()
    if (more.value) observer.observe(more.value)
  },
  { flush: 'post' },
)
onBeforeUnmount(() => observer.disconnect())

/** The first match is always visible, also after the user has scrolled down. */
const content = useTemplateRef('content')
watch([search, filter], async () => {
  limit.value = rowsAtOnce
  await nextTick()
  content.value?.scrollIntoView({ block: 'start' })
})

/** Esc first ends the search, and closes the overlay after that. */
function endSearch(event: KeyboardEvent) {
  if (!search.value) return
  event.preventDefault()
  search.value = ''
}

/** Enter closes the keyboard of a phone, which covers a part of the list. */
function submitSearch() {
  if (isPhone()) (document.activeElement as HTMLElement | null)?.blur()
}

/** The second click of a double click was meant for the button that opened the overlay. */
const open = (book: Book, { detail }: MouseEvent) => detail < 2 && emit('open', book, !detail)
</script>

<template>
  <AppOverlay :title="friend ? `${friend.username}’s books` : 'Your books'" :steady="books.length > 0" @close="emit('close')">
    <!-- How many books the list has, also those whose rows are not there yet. -->
    <template v-if="books.length" #beside-title>
      <BesideTitle>
        <span class="count">
          <span aria-hidden="true">{{ found.length }}</span>
          <span class="hidden" role="status">{{ countText }}</span>
        </span>
      </BesideTitle>
    </template>
    <div ref="content" class="books">
      <!-- On a phone, the keyboard would cover the books, so it only opens when the user wants it. -->
      <form v-if="books.length" class="search" role="search" @submit.prevent="submitSearch" @keydown.esc="endSearch">
        <InputField
          v-model="search"
          label="Search title or author"
          label-hidden
          clearable
          placeholder="Search title or author"
          name="list-search"
          autocomplete="off"
          spellcheck="false"
          enterkeyhint="search"
          maxlength="200"
          :autofocus="!isPhone()"
        >
          <template #icon><SearchIcon /></template>
        </InputField>
        <BookFilters v-model="filter" class="filters" />
      </form>
      <p role="status">{{ emptyText }}</p>
      <ul v-if="shown.length">
        <li v-for="book in shown" :key="book.id" :class="{ muted: book.loan || !book.owned }">
          <button type="button" @click="open(book, $event)">
            <LazyCover class="cover" :book="book" :glowing="book.reading === 'now'" />
            <span class="text">
              <strong>{{ book.title }}</strong>
              <small>{{ book.author }}</small>
              <span v-if="book.reading === 'now'" class="reading"><ReadingNote /></span>
              <LoanNote v-if="book.loan" class="loan" :loan="book.loan" :size="20" />
            </span>
          </button>
        </li>
      </ul>
      <div v-if="shown.length < found.length" ref="more" class="more" />
    </div>
  </AppOverlay>
</template>

<style scoped>
/* Like the number next to the title of the own shelf. */
.count {
  position: relative;
  display: flex;
  height: 26px;
  align-items: baseline;
  padding: 0 10px;
  border-radius: 13px;
  background: var(--color-surface-raised);
  color: var(--color-text-muted);
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}

/* The digits stand 18 of the 26 pixels below the top, which puts them exactly in the middle. */
.count::before {
  height: 18px;
  content: '';
}

.books {
  position: relative;
}

.more {
  position: absolute;
  bottom: 0;
  height: min(1200px, 100%);
  inset-inline: 0;
  pointer-events: none;
}

/* Stays at the top while the list scrolls. As wide as the rows, which are a little wider than the content. */
.search {
  position: sticky;
  z-index: 1;
  top: -4px;
  margin: -4px -8px 0;
  padding: 4px 8px 8px;
  background: var(--color-surface);
}

/* The space for the X is only needed when there is a text. Otherwise, small phones cut off the placeholder. */
.search :deep(input:placeholder-shown) {
  padding-right: 8px;
}

.filters {
  margin-top: 8px;
}

p {
  margin: 0;
  color: var(--color-text-muted);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.search + p:not(:empty) {
  margin-top: 12px;
}

ul {
  display: grid;
  margin: 0 -8px -12px;
  padding: 0;
  /* Keeps the backgrounds of two grayed out rows apart. */
  gap: 2px;
  grid-template-columns: minmax(0, 1fr);
  list-style: none;
}

/* Those that can't be seen are not drawn yet. */
li {
  contain-intrinsic-size: auto 88px;
  content-visibility: auto;
}

button {
  display: flex;
  width: 100%;
  align-items: center;
  padding: 8px;
  border: 0;
  /* With the keyboard, a row does not end up behind the search and the filters. */
  scroll-margin-top: 84px;
  border-radius: 12px;
  background: none;
  color: inherit;
  cursor: pointer;
  gap: 16px;
  text-align: left;
  transition: background-color 0.15s;
}

/* Inside of the row, which cuts off everything around it. */
button:focus-visible {
  outline-offset: -2px;
}

button:active {
  background: var(--color-surface-hover);
}

.cover {
  width: 48px;
  flex: none;
}

.text {
  min-width: 0;
  flex: 1;
  line-height: 1.3;
}

strong,
small {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow-wrap: anywhere;
}

small {
  margin-top: 2px;
  color: var(--color-text-muted);
  font-size: 0.875rem;
  -webkit-line-clamp: 1;
}

/* In a line of its own, also next to a short note about the loan. */
.reading {
  display: flex;
  margin-top: 6px;
}

.loan {
  margin-top: 4px;
  font-size: 0.875rem;
  gap: 6px;
}

/* A book that is lent, borrowed or not owned is grayed out. */
.muted {
  border-radius: 12px;
  background: var(--color-surface-muted);
}

.muted .cover {
  filter: grayscale(0.8) brightness(0.7);
}

.muted strong {
  color: var(--color-text-muted);
}

/* Darker than its row, so that it stays easy to read. */
.muted .reading > * {
  background: var(--color-surface);
}

.muted button:active {
  background: color-mix(in srgb, var(--color-text) 9%, transparent);
}

@media (hover: hover) {
  button:hover:not(:active) {
    background: var(--color-surface-raised);
  }

  .muted button:hover:not(:active) {
    background: color-mix(in srgb, var(--color-text) 5%, transparent);
  }
}

@media (prefers-reduced-motion: reduce) {
  button {
    transition: none;
  }
}
</style>
