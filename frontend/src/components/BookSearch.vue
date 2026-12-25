<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { readIsbn, type FoundBook } from '../../../shared/books.ts'
import { loadCovers, searchBooks } from '../books.ts'
import BookCover from './BookCover.vue'
import GoogleLink from './GoogleLink.vue'
import GoogleNote from './GoogleNote.vue'
import InputField from './InputField.vue'
import SearchingIcon from './SearchingIcon.vue'

const emit = defineEmits<{ choose: [book: FoundBook] }>()
const text = defineModel<string>({ required: true })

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

let timer: ReturnType<typeof setTimeout> | undefined
let controller: AbortController | undefined
let searched = ''

/** Stops the old search and takes its books away, as they are no answer to the new text. */
function reset() {
  clearTimeout(timer)
  controller?.abort()
  searching.value = false
  books.value = []
  opened.value = []
  status.value = ''
  error.value = undefined
}
onUnmounted(reset)

// While typing, the search starts as soon as the text stays the same for a moment.
watch(text, () => {
  const wanted = text.value.trim()
  if (wanted === searched) return
  reset()
  searched = ''
  // An ISBN finds nothing until all of its digits are there.
  const isUnfinished = /^\d{5,12}$/.test(withoutHyphens(wanted)) && !readIsbn(wanted)
  if (wanted.length < 3 || isUnfinished) return
  searching.value = true
  timer = setTimeout(search, 500)
})

const withoutHyphens = (text: string) => text.replace(/[\s-]/g, '')

async function search() {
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
    // Enter asks again.
    if (result.incomplete) searched = ''
  })
  if (signal.aborted) return
  searching.value = false
  if (errors) {
    error.value = errors.form
    // The same text can be tried again.
    searched = ''
    return
  }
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
    <form class="search" role="search" @submit.prevent="search">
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
      >
        <template #icon>
          <SearchingIcon v-if="searching" />
          <svg v-else viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="m16 16 4.5 4.5" />
            <circle cx="11" cy="11" r="6.5" />
          </svg>
        </template>
      </InputField>
    </form>
    <GoogleNote class="google"><h3 v-if="fromGoogle.length > 0">{{ parts[0]!.name }}</h3></GoogleNote>
    <!-- Books that can be seen need no text about them. -->
    <p role="status" :class="{ hidden: books.length > 0 }">{{ searching ? 'Searching…' : status }}</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <template v-for="{ name, service, books } in parts" :key="service">
      <h3 v-if="books !== fromGoogle" class="library">{{ name }}</h3>
      <ul :aria-label="name">
        <li v-for="(book, index) in opened.includes(service) ? books : books.slice(0, firstBooks)" :key="index">
          <button type="button" @click="emit('choose', book)">
            <span class="picture">
              <!-- With its own key, as it would keep the cover of the book that was here before. -->
              <BookCover :key="book.googleId ?? book.isbn ?? index" :title="book.title" :url="book.coverUrl" />
            </span>
            <span class="text">
              <strong>{{ book.title }}</strong>
              <span v-if="book.author" class="author">{{ book.author }}</span>
              <small v-if="facts(book) || book.googleId">{{ facts(book) }}</small>
            </span>
          </button>
          <GoogleLink v-if="book.googleId" :id="book.googleId" :title="book.title" />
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
  margin: -4px -8px 0;
  padding: 4px 8px 8px;
  background: var(--color-surface);
}

svg {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 2;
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

li {
  position: relative;
}

button {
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

li > button {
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

button:active {
  background: var(--color-surface-hover);
}

@media (hover: hover) {
  button:hover {
    background: var(--color-surface-raised);
  }
}

button:focus-visible {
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

/* The link to Google is at the end of the line with the year and the pages, which is always the last one. */
li > a {
  position: absolute;
  right: 8px;
  bottom: 1px;
}

li:has(> a) .text {
  align-content: end;
}

li:has(> a) small {
  height: 28px;
  padding-right: 100px;
  line-height: 28px;
}

/* Without enough space, the year and the pages are below each other. The link is as high as both lines, so
   that it covers no other text. */
@container (max-width: 310px) {
  li:has(> a) small {
    display: grid;
    height: auto;
    min-height: 38px;
    align-content: center;
    line-height: inherit;
  }
}
</style>
