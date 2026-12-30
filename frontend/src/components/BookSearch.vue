<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { readIsbn, type FoundBook } from '../../../shared/books.ts'
import { loadCovers, searchBooks } from '../books.ts'
import { canScan } from '../device.ts'
import { gift, type FoundWishes } from '../foundWishes.ts'
import BookCover from './BookCover.vue'
import BookLabel from './BookLabel.vue'
import GoogleLink from './GoogleLink.vue'
import GoogleNote from './GoogleNote.vue'
import IconButton from './IconButton.vue'
import InputField from './InputField.vue'
import SearchIcon from './SearchIcon.vue'
import SearchingIcon from './SearchingIcon.vue'
import SwipeRow from './SwipeRow.vue'

const { wishes } = defineProps<{ wishes: FoundWishes }>()
const emit = defineEmits<{ choose: [book: FoundBook]; scan: [] }>()
const text = defineModel<string>({ required: true })

const hasScanner = canScan()
const books = ref<FoundBook[]>([])
const searching = ref(false)
const status = ref('')
const error = ref<string>()
// Google wants its results to be apart from all others, with its logo next to them and next to the search
// field, but not twice: https://developers.google.com/books/branding
const fromGoogle = computed(() => books.value.filter(({ googleId }) => googleId))
const parts = computed(() =>
  [
    { name: 'Google Books search results', service: 'Google Books', books: fromGoogle.value },
    {
      name: 'From the German National Library',
      service: 'the German National Library',
      books: books.value.filter(({ googleId }) => !googleId),
    },
  ].filter(({ books }) => books.length > 0),
)

// So that the second part is not far away.
const firstBooks = 5
/** The services with all of their books in the page. */
const opened = ref<string[]>([])

async function showAll(service: string, event: MouseEvent) {
  const list = (event.currentTarget as HTMLElement).previousElementSibling!
  opened.value.push(service)
  await nextTick()
  // The button is gone now.
  list.children[firstBooks]!.querySelector('button')!.focus()
}

let controller: AbortController | undefined
let searched = ''

/** Stops the old search and takes its books away, as they are no answer to the new text. */
function reset() {
  controller?.abort()
  searching.value = false
  books.value = []
  opened.value = []
  status.value = ''
  error.value = undefined
  wishes.forgetErrors()
}
onUnmounted(reset)

// The new text is only searched for when the user asks for it.
watch(text, () => {
  if (text.value.trim() === searched) return
  reset()
  searched = ''
})

defineExpose({
  /** Searches for the text of a scanned barcode, also when it is the same one again. */
  searchScanned: () => {
    searched = ''
    void search(true)
  },
})

const withoutHyphens = (text: string) => text.replace(/[\s-]/g, '')

/** With `openSingle`, a book that is the only result is chosen at once. */
async function search(openSingle = false) {
  const wanted = text.value.trim()
  if (!wanted || wanted === searched) return
  reset()
  searched = wanted
  if (/^\d{9,}[\dx]$/i.test(withoutHyphens(wanted)) && !readIsbn(wanted)) {
    error.value = 'This is no valid ISBN. Check the digits.'
    return
  }
  const { signal } = (controller = new AbortController())
  searching.value = true
  const errors = await searchBooks(wanted, signal, (result) => {
    if (signal.aborted) return
    books.value = result.books
    status.value = describe(result.books.length, result.incomplete)
    // The same text can be searched for again.
    if (result.incomplete) searched = ''
  })
  if (signal.aborted) return
  searching.value = false
  if (errors) {
    error.value = errors.form
    searched = ''
    return
  }
  if (books.value.length) void wishes.load()
  if (openSingle && books.value.length === 1) emit('choose', books.value[0]!)
  // The results do not wait for their covers.
  const isbns = books.value.flatMap(({ isbn, coverUrl }) => (isbn && !coverUrl ? [isbn] : []))
  if (isbns.length === 0) return
  await loadCovers(isbns, (covers) => {
    if (signal.aborted) return
    for (const book of books.value) book.coverUrl ??= covers[book.isbn ?? ''] ?? null
  })
}

function describe(count: number, incomplete: boolean): string {
  if (count > 0) return count === 1 ? '1 book found.' : `${count} books found.`
  if (incomplete) return 'No matching books, but not every service could be reached. Try again later.'
  return 'No matching books.'
}

// The number and the word after it stay in one line.
const facts = ({ year, pages }: FoundBook) =>
  [year, pages && (pages === 1 ? '1\u00a0page' : `${pages}\u00a0pages`)].filter(Boolean).join(', ')
</script>

<template>
  <div>
    <form class="search" role="search" @submit.prevent="search()">
      <div class="search-field">
        <InputField
          v-model="text"
          label="Title, author or ISBN"
          label-hidden
          placeholder="Title, author or ISBN"
          name="search"
          autocomplete="off"
          spellcheck="false"
          enterkeyhint="search"
          maxlength="200"
          autofocus
        />
        <button type="submit" aria-label="Search" :disabled="!text.trim()">
          <SearchingIcon v-if="searching" />
          <SearchIcon v-else />
        </button>
      </div>
      <IconButton v-if="hasScanner" label="Scan the barcode" @click="emit('scan')">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.9">
            <path d="M8.2 4.6H6A1.4 1.4 0 0 0 4.6 6v2.2M15.8 4.6H18A1.4 1.4 0 0 1 19.4 6v2.2" />
            <path d="M8.2 19.4H6A1.4 1.4 0 0 1 4.6 18v-2.2M15.8 19.4H18a1.4 1.4 0 0 0 1.4-1.4v-2.2" />
            <path d="M8.2 9v5.8M12 9v5.8M15.8 9v5.8" />
          </g>
        </svg>
      </IconButton>
    </form>
    <GoogleNote class="google"><h3 v-if="fromGoogle.length > 0">{{ parts[0]!.name }}</h3></GoogleNote>
    <!-- Books that can be seen need no text about them. -->
    <p role="status" :class="{ hidden: books.length > 0 }">{{ searching ? 'Searching…' : status }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <template v-for="{ name, service, books } in parts" :key="service">
      <h3 v-if="books !== fromGoogle" class="library">{{ name }}</h3>
      <ul :aria-label="name">
        <li v-for="(book, index) in opened.includes(service) ? books : books.slice(0, firstBooks)" :key="index">
          <!-- On phones, dragging a book puts it on the wishlist or takes it off. -->
          <SwipeRow v-bind="wishes.swipes(book)">
            <button type="button" @click="emit('choose', book)">
              <span class="picture">
                <!-- With its own key, as it would keep the cover of the book that was here before. -->
                <BookCover :key="book.googleId ?? book.isbn ?? index" :title="book.title" :url="book.coverUrl" />
              </span>
              <span class="text">
                <strong>{{ book.title }}</strong>
                <span v-if="book.author" class="author">{{ book.author }}</span>
                <BookLabel v-if="wishes.has(book)" class="wished" text="On your wishlist" :icon="gift" />
                <small v-if="facts(book) || book.googleId">{{ facts(book) }}</small>
              </span>
            </button>
            <GoogleLink v-if="book.googleId" :id="book.googleId" :title="book.title" />
          </SwipeRow>
          <p v-if="wishes.errorOf(book)" class="error" role="alert">{{ wishes.errorOf(book) }}</p>
        </li>
      </ul>
      <button
        v-if="books.length > firstBooks && !opened.includes(service)"
        type="button"
        class="more"
        @click="showAll(service, $event)"
      >
        Show {{ books.length - firstBooks }} more<span class="hidden"> from {{ service }}</span>
      </button>
    </template>
  </div>
</template>

<style scoped>
/* Stays at the top while the list scrolls. A little wider than the results. */
.search {
  position: sticky;
  z-index: 1;
  top: -4px;
  display: flex;
  margin: -4px -8px 0;
  padding: 4px 8px 8px;
  background: var(--color-surface);
  gap: 8px;
}

/* The button is the end of the field, which leaves the most space for the text on small phones. One border
   goes around both. The class is not just "field", as the root of the InputField has that one. */
.search-field {
  display: flex;
  min-width: 0;
  height: 48px;
  flex: 1;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface-raised);
  transition: border-color 0.15s;
}

@media (hover: hover) {
  .search-field:hover {
    border-color: var(--color-text);
  }
}

.search-field:has(:deep(input:focus-visible)) {
  border-color: var(--color-accent);
  outline: 2px solid var(--color-accent);
  outline-offset: -1px;
}

.search-field > :first-child {
  min-width: 0;
  flex: 1;
}

/* The corners fit into those of the border. */
.search-field :deep(input) {
  height: 46px;
  border: 0;
  border-radius: 7px 0 0 7px;
  outline: none;
}

/* So that the whole placeholder fits next to both buttons. */
@media (max-width: 359px) {
  .search-field :deep(input) {
    padding-inline: 10px;
  }

  .search-field :deep(input)::placeholder {
    font-size: 0.75rem;
  }
}

.search-field > button {
  display: grid;
  width: 47px;
  height: 46px;
  flex: none;
  padding: 0;
  border: 0;
  border-radius: 0 7px 7px 0;
  background: var(--color-accent);
  color: var(--color-on-accent);
  cursor: pointer;
  place-items: center;
  transition: background-color 0.15s;
}

@media (hover: hover) {
  .search-field > button:enabled:hover {
    background: color-mix(in srgb, var(--color-accent), var(--color-text) 20%);
  }
}

.search-field > button:enabled:active {
  background: color-mix(in srgb, var(--color-accent), var(--color-background) 15%);
}

/* Reaches a little below the frame, which has the same color, so that no thin line shows between them. */
.search-field:has(:deep(input:focus-visible)) > button {
  border-radius: 0 6px 6px 0;
}

/* Inside of the button, as the frame around the whole field is for the text. */
.search-field > button:focus-visible {
  outline-color: var(--color-on-accent);
  outline-offset: -5px;
}

.search-field > button:disabled {
  background: var(--color-surface-hover);
  color: var(--color-text-muted);
  cursor: not-allowed;
}

p {
  margin: 12px 0 0;
  color: var(--color-text-muted);
}

p:empty {
  margin: 0;
}

.error {
  color: var(--color-danger);
}

h3 {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.875rem;
  font-weight: 400;
}

.library {
  margin-top: 16px;
  padding-top: 20px;
  border-top: 1px solid var(--color-surface-hover);
}

ul {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  margin: 4px -8px 0;
  padding: 0;
  list-style: none;
}

li button,
.more {
  padding: 8px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: inherit;
  cursor: pointer;
  /* Not below the search field. */
  scroll-margin-top: 60px;
  text-align: left;
  transition: background-color 0.15s;
}

li button {
  display: flex;
  width: 100%;
  gap: 16px;
}

/* Starts below the titles of the books. */
.more {
  min-height: 44px;
  margin-left: 56px;
  color: var(--color-text-muted);
  font-size: 0.875rem;
  font-weight: 600;
}

li button:active,
.more:active {
  background: var(--color-surface-hover);
}

@media (hover: hover) {
  li button:hover,
  .more:hover {
    background: var(--color-surface-raised);
  }
}

li button:focus-visible,
.more:focus-visible {
  outline-offset: -2px;
}

.picture {
  width: 48px;
  flex: none;
}

.text {
  display: grid;
  min-width: 0;
  align-content: center;
  line-height: 1.35;
}

strong,
.author {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow-wrap: anywhere;
}

small {
  color: var(--color-text-muted);
  font-size: 0.875rem;
}

.wished {
  margin: 6px 0 4px;
  justify-self: start;
}

/* Below the text of the book. */
li .error {
  margin: 0;
  padding: 0 8px 8px 72px;
  font-size: 0.875rem;
  line-height: 1.2;
}

/* The link to Google is at the end of the line with the year and the pages, which is always the last one. */
li a {
  position: absolute;
  right: 8px;
  bottom: 1px;
}

li:has(a) .text {
  align-content: end;
}

li:has(a) small {
  height: 28px;
  padding-right: 100px;
  line-height: 28px;
}

/* Without enough space, the year and the pages are below each other. The link is as high as both lines, so
   that it covers no other text. */
@container (max-width: 310px) {
  li:has(a) small {
    display: grid;
    height: auto;
    min-height: 38px;
    align-content: center;
    line-height: inherit;
  }
}
</style>
