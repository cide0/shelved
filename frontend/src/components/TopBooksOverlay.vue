<script setup lang="ts">
// The five favorite books of a user. On the own shelf, they are chosen and sorted here.
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { maxTopBooks, type Book } from '../../../shared/books.ts'
import type { Person } from '../../../shared/friends.ts'
import { isPhone } from '../device.ts'
import { matches, wordsOf } from '../matching.ts'
import { useDoubleClicks } from '../removing.ts'
import { useSortingTop } from '../sortingTop.ts'
import AppOverlay from './AppOverlay.vue'
import InputField from './InputField.vue'
import LazyCover from './LazyCover.vue'
import SearchIcon from './SearchIcon.vue'

const { friend, books, ids } = defineProps<{
  /** Whose shelf it is. Without a friend, it is the user's own one. */
  friend?: Person
  /** All on the shelf. */
  books: Book[]
  /** The favorite ones in their order. */
  ids: number[]
  /** Why the last change could not be saved. */
  error?: string
}>()
const emit = defineEmits<{
  close: []
  change: [ids: number[]]
  /** A book should be taken off the shelf. */
  open: [book: Book, byKeyboard: boolean]
}>()

/** A book that has just left the shelf is not here any longer. */
const top = computed(() => ids.flatMap((id) => books.find((book) => book.id === id) ?? []))
/** Only the first free place can be filled, so there are never gaps. */
const freePlaces = computed(() =>
  friend ? [] : Array.from({ length: maxTopBooks - top.value.length }, (_, i) => top.value.length + 1 + i),
)

const overlay = useTemplateRef('overlay')
const content = useTemplateRef('content')
const { justChanged, skipDoubleClick } = useDoubleClicks()
const said = ref('')

/** The first of these that is there and can be used gets the focus. */
function focus(...selectors: string[]) {
  const found = selectors.map((selector) => content.value!.querySelector<HTMLElement>(`${selector}:not(:disabled)`))
  found.find(Boolean)?.focus()
}

function save(list: Book[], text: string) {
  justChanged()
  said.value = text
  emit('change', list.map(({ id }) => id))
}

async function put(book: Book, index: number) {
  const list = top.value.filter((other) => other !== book)
  save([...list.slice(0, index), book, ...list.slice(index)], `“${book.title}” is number ${index + 1} now.`)
  await nextTick()
}

async function move(book: Book, by: 1 | -1) {
  await put(book, top.value.indexOf(book) + by)
  // At the end of the list, only the other direction is left.
  const buttons = ['.up', '.down'].map((button) => `[data-book="${book.id}"] ${button}`)
  focus(...(by < 0 ? buttons : buttons.reverse()))
}

const { held, events, skipClick } = useSortingTop(
  useTemplateRef('list'),
  () => top.value.map(({ id }) => id),
  async (from, to) => {
    const book = top.value[from]!
    await put(book, to)
    // The user is already looking at it.
    content.value!.querySelector<HTMLElement>(`[data-book="${book.id}"] .book`)?.focus({ preventScroll: true })
  },
)

async function remove(book: Book) {
  const index = top.value.indexOf(book)
  const list = top.value.filter((other) => other !== book)
  save(list, `“${book.title}” is no longer in your top 5.`)
  await nextTick()
  const next = list[Math.min(index, list.length - 1)]
  focus(`[data-book="${next?.id}"] .remove`, '.choose')
}

/** The second click of a double click was meant for what was here before, such as the button that opened the overlay. */
const open = (book: Book, { detail }: MouseEvent) => detail < 2 && emit('open', book, !detail)

const choosing = ref(false)
const search = ref('')
/** The best rated ones come first. */
const choices = computed(() => {
  const words = wordsOf(search.value)
  return books
    .filter((book) => !ids.includes(book.id) && matches(book, words))
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title, 'en'))
})
const emptyText = computed(() => {
  if (choices.value.length) return ''
  if (!books.length) return 'Your shelf is still empty. Add a book with the plus button first.'
  return top.value.length === books.length ? 'All books on your shelf are in your top 5 already.' : 'No matching books'
})

async function openChoices() {
  justChanged()
  said.value = search.value = ''
  choosing.value = true
  await nextTick()
  overlay.value!.startAgain()
  // On a phone, the keyboard would cover the books.
  if (!isPhone()) focus('input')
}

async function closeChoices() {
  choosing.value = false
  await nextTick()
  overlay.value!.startAgain()
  // So that one book after the other can be chosen.
  focus('.choose', 'li:last-child .up')
}

function choose(book: Book) {
  save([...top.value, book], `“${book.title}” is number ${top.value.length + 1} now.`)
  void closeChoices()
}

/** Enter closes the keyboard of a phone, which covers a part of the books. */
function submitSearch() {
  if (isPhone()) (document.activeElement as HTMLElement | null)?.blur()
}

const title = computed(() => {
  if (choosing.value) return `Choose number ${top.value.length + 1}`
  return friend ? `${friend.username}’s top 5 books` : 'Your top 5 books'
})
</script>

<template>
  <AppOverlay
    ref="overlay"
    :title="title"
    :steady="!friend"
    :can-go-back="choosing"
    @close="emit('close')"
    @back="closeChoices"
  >
    <div ref="content" @click.capture="skipDoubleClick">
      <p class="hidden" role="status">{{ said }}</p>
      <template v-if="choosing">
        <form role="search" @submit.prevent="submitSearch">
          <InputField
            v-model="search"
            label="Search title or author"
            label-hidden
            clearable
            placeholder="Search title or author"
            name="top-search"
            autocomplete="off"
            spellcheck="false"
            enterkeyhint="search"
            maxlength="200"
          >
            <template #icon><SearchIcon /></template>
          </InputField>
        </form>
        <p class="empty" role="status">{{ emptyText }}</p>
        <ul class="choices">
          <li v-for="book in choices" :key="book.id">
            <button type="button" @click="choose(book)">
              <LazyCover class="cover" :book="book" />
              <strong>{{ book.title }}</strong>
              <small>{{ book.author }}</small>
            </button>
          </li>
        </ul>
      </template>
      <p v-else-if="friend && !top.length" class="empty">{{ friend.username }} hasn’t chosen a top 5 yet.</p>
      <ol v-else ref="list" class="top" :class="{ own: !friend }" v-on="friend ? {} : events" @click.capture="skipClick">
        <li v-for="(book, index) in top" :key="book.id" :data-book="book.id" class="place">
          <div class="row" :class="{ held: held === book.id }">
            <button type="button" class="book" @click="open(book, $event)">
              <span class="hidden">{{ index + 1 }}</span>
              <span class="picture"><LazyCover class="cover" :book="book" /></span>
              <span class="text">
                <strong>{{ book.title }}</strong>
                <small>{{ book.author }}</small>
              </span>
            </button>
            <div v-if="!friend" class="buttons">
              <button type="button" class="up" :aria-label="`Move “${book.title}” up`" :disabled="index === 0" @click="move(book, -1)">
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m6 14.500 6-6 6 6" /></svg>
              </button>
              <button
                type="button"
                class="down"
                :aria-label="`Move “${book.title}” down`"
                :disabled="index === top.length - 1"
                @click="move(book, 1)"
              >
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m6 9.500 6 6 6-6" /></svg>
              </button>
              <button type="button" class="remove" :aria-label="`Remove “${book.title}” from your top 5`" @click="remove(book)">
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" /></svg>
              </button>
            </div>
          </div>
          <span class="number" aria-hidden="true">{{ index + 1 }}</span>
        </li>
        <li v-for="(place, index) in freePlaces" :key="`place ${place}`" class="place">
          <component :is="index ? 'div' : 'button'" :type="index ? undefined : 'button'" class="free" :class="{ choose: !index }" @click="index || openChoices()">
            <span class="hidden">{{ place }}</span>
            <span class="picture">
              <span class="frame">
                <svg v-if="!index" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
              </span>
            </span>
            <strong v-if="!index">Choose a book</strong>
            <span v-else class="hidden">Still free</span>
          </component>
          <span class="number" aria-hidden="true">{{ place }}</span>
        </li>
      </ol>
    </div>
    <template v-if="error && !choosing" #footer>
      <p class="error" role="alert">{{ error }}</p>
    </template>
  </AppOverlay>
</template>

<style scoped>
ol,
ul {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}

p {
  margin: 0;
}

.empty {
  color: var(--color-text-muted);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.empty:empty {
  display: none;
}

.error {
  padding: 14px 24px 20px;
  border-top: 1px solid var(--color-surface-hover);
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}

svg {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

strong,
small {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  overflow-wrap: anywhere;
}

small {
  color: var(--color-text-muted);
  font-size: 0.875rem;
}

.top {
  /* For the numbers, which reach out of the covers. */
  padding-top: 6px;
  gap: 18px;
  isolation: isolate;
  grid-template-columns: minmax(0, 1fr);
}

.place {
  --cover: 68px;
  --picture: 88px;

  position: relative;
}

/* What moves when the books are sorted. The numbers stay above it. */
.row {
  position: relative;
  z-index: 0;
  display: flex;
  align-items: center;
  gap: 18px;
  /* There is only room for growing on the left. On the right, the overlay would get a scroll bar. */
  transform-origin: right;
}

/* One background for the book and its buttons. */
.row::before {
  position: absolute;
  z-index: -1;
  border-radius: 14px;
  content: '';
  inset: -8px -11px -8px -12px;
}

.row:not(.held):has(.book:active)::before {
  background: var(--color-surface-hover);
}

.held {
  z-index: 1;
  cursor: grabbing;
  scale: 1.02;
}

.held::before {
  background: var(--color-surface-raised);
  box-shadow: 0 12px 28px var(--color-shadow);
}

.held .book {
  cursor: inherit;
}

/* Holding a finger on a book lifts it, and selects no text. */
.own .row {
  -webkit-touch-callout: none;
  user-select: none;
  -webkit-user-select: none;
}

/* The best one is a little bigger. */
.place:first-child {
  --cover: 88px;
}

/* Reaches to the edges of the background of its row, so that the number is inside too. */
.book {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  padding: 8px 11px 8px 12px;
  border: 0;
  border-radius: 14px;
  margin: -8px -11px -8px -12px;
  background: none;
  color: inherit;
  cursor: pointer;
  gap: 18px;
  text-align: left;
}

/* Closer than usual, as there is no more room above the first one. */
.book:focus-visible {
  outline-offset: 0;
}

.picture {
  /* All titles begin at the same place. */
  width: var(--picture);
  flex: none;
}

.picture .cover,
.frame {
  width: var(--cover);
  margin-inline: auto;
}

.number {
  position: absolute;
  z-index: 2;
  /* At the corner of the cover, which is in the middle of its place. */
  top: calc(50% - var(--cover) * 0.75 - 7px);
  left: calc(var(--picture) / 2 - var(--cover) / 2 - 10px);
  display: grid;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: var(--color-surface-hover);
  box-shadow: 0 0 0 3px var(--color-surface);
  color: var(--color-text);
  font-size: 0.9375rem;
  font-weight: 800;
  line-height: 1;
  place-items: center;
  /* A click on it is one on the book. */
  pointer-events: none;
}

/* Gold, silver and bronze. */
.place[data-book]:nth-child(-n + 3) .number {
  background: linear-gradient(135deg, var(--color-gold-bright), var(--color-gold));
  color: var(--color-ink);
}

.place[data-book]:nth-child(2) .number {
  background: linear-gradient(135deg, var(--color-text), var(--color-steel) 60%);
}

.place[data-book]:nth-child(3) .number {
  background: linear-gradient(135deg, var(--color-oak), var(--color-cardboard) 60%);
}

.text {
  min-width: 0;
  flex: 1;
  line-height: 1.3;
}

.text strong {
  font-size: 1.0625rem;
  -webkit-line-clamp: 3;
}

.place:first-child .text strong {
  font-size: 1.25rem;
  letter-spacing: -0.01em;
  line-height: 1.2;
}

.text small {
  margin-top: 4px;
  -webkit-line-clamp: 2;
}

.buttons {
  display: grid;
  flex: none;
  align-items: center;
  /* The X ends where the button that closes the overlay has its own. */
  margin-right: -10px;
  grid-template: 'up remove' 44px 'down remove' 44px / 44px 44px;
}

.remove {
  grid-area: remove;
}

.buttons button {
  display: grid;
  width: 44px;
  height: 44px;
  /* Keeps the circle away from the edge of the background of the row. */
  padding: 3px;
  border: 0;
  border-radius: 50%;
  background: none content-box;
  color: var(--color-text-muted);
  cursor: pointer;
  place-items: center;
  transition:
    background-color 0.15s,
    color 0.15s;
}

.buttons button:disabled {
  cursor: default;
  opacity: 0.3;
}

/* Also shows on the background of the row. */
.buttons button:active:not(:disabled) {
  background-color: color-mix(in srgb, var(--color-text) 14%, transparent);
  color: var(--color-text);
}

.free {
  display: flex;
  width: 100%;
  align-items: center;
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: none;
  color: inherit;
  gap: 18px;
  text-align: left;
}

.frame {
  display: grid;
  border: 2px dashed var(--color-surface-hover);
  border-radius: 6px;
  aspect-ratio: 2 / 3;
  place-items: center;
}

.free:not(.choose) .number {
  background: var(--color-surface-raised);
  color: var(--color-text-muted);
}

.choose {
  cursor: pointer;
}

.choose .frame {
  border-color: var(--color-accent);
  background: color-mix(in srgb, var(--color-accent) 10%, transparent);
  color: var(--color-accent);
}

.choices {
  gap: 20px 16px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

/* Those that can't be seen are not drawn yet. */
.choices li {
  contain-intrinsic-size: auto 260px;
  content-visibility: auto;
  /* The shadow and the frame of the focus reach out of it. */
  overflow-clip-margin: 14px;
}

form {
  margin-bottom: 20px;
}

.choices button {
  display: flex;
  width: 100%;
  flex-direction: column;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  cursor: pointer;
  font-size: 0.875rem;
  gap: 3px;
  line-height: 1.3;
  text-align: left;
}

.choices .cover {
  width: 100%;
  margin-bottom: 5px;
}

.choices strong {
  font-weight: 600;
  -webkit-line-clamp: 2;
}

.choices small {
  -webkit-line-clamp: 1;
}

.choices button:focus-visible {
  outline: none;
}

.choices button:focus-visible .cover {
  border-radius: 6px;
  outline: 2px solid var(--color-text);
  outline-offset: 3px;
}

/* The titles need the space more. */
@container (max-width: 459px) {
  .choices {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .own .place {
    --cover: 64px;
    --picture: 64px;
  }

  .own .row,
  .own .book,
  .own .free {
    gap: 12px;
  }

  .own .buttons {
    grid-template-columns: 40px 40px;
  }

  .own .buttons button {
    width: 40px;
    padding: 5px 3px;
  }

  .own .place .text strong {
    font-size: 1rem;
  }
}

@media (hover: hover) {
  .row:hover:not(:has(.book:active))::before {
    background: var(--color-surface-raised);
  }

  .buttons button:hover:not(:disabled, :active) {
    background-color: color-mix(in srgb, var(--color-text) 9%, transparent);
    color: var(--color-text);
  }

  .choose:hover .frame {
    background: color-mix(in srgb, var(--color-accent) 20%, transparent);
  }

  /* The same frame as in CoversOverlay.vue. */
  .choices button:hover:not(:focus-visible) .cover {
    outline: 2px solid var(--color-border);
    outline-offset: 3px;
  }
}

@media (prefers-reduced-motion: no-preference) {
  /* It stays above the others until it is in its place. */
  .row {
    transition:
      scale 0.2s,
      z-index 0s 0.25s;
  }

  .held {
    transition: scale 0.2s;
  }

  .row::before {
    transition:
      background-color 0.15s,
      box-shadow 0.2s;
  }

  .choose .frame {
    transition: background-color 0.15s;
  }
}

@media (prefers-reduced-motion: reduce) {
  .buttons button {
    transition: none;
  }
}
</style>
