<script setup lang="ts">
import { computed, inject, nextTick, onUnmounted, reactive, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  noOwnDetails,
  readIsbn,
  shelfFull,
  type Book,
  type Cover,
  type FoundBook,
  type OwnDetails,
} from '../../../shared/books.ts'
import type { BoughtCover } from '../../../shared/shop.ts'
import { isVisible } from '../../../shared/text.ts'
import type { Wish } from '../../../shared/wishes.ts'
import { addBook, isbnText, loadCover } from '../books.ts'
import { createCoverForForm, takeForm } from '../makingCovers.ts'
import { roomCheck } from '../room.ts'
import { useSending } from '../sending.ts'
import { addWish } from '../wishes.ts'
import AppButton from './AppButton.vue'
import AppOverlay from './AppOverlay.vue'
import BarcodeScanner from './BarcodeScanner.vue'
import BookCover from './BookCover.vue'
import BookFields from './BookFields.vue'
import BookSearch from './BookSearch.vue'
import GoogleLink from './GoogleLink.vue'
import GoogleNote from './GoogleNote.vue'
import ListSwitch from './ListSwitch.vue'
import NewCover from './NewCover.vue'
import OwnFields from './OwnFields.vue'

const { isShelfFull, addLate } = defineProps<{
  /** Only the wishlist takes books then. On a visit, only the backend knows about it. */
  isShelfFull?: boolean
  /** Takes a book that only arrives after the window was closed, when it can't tell anything any more. */
  addLate?: (book: Book) => void
}>()
const emit = defineEmits<{ close: []; added: [book: Book]; wished: [wish: Wish] }>()

let isClosed = false
onUnmounted(() => (isClosed = true))

/** The user comes back from making a cover for the book that they were typing in. */
const waiting = takeForm()

// "edit" are the fields with the details of a found book, "type" the same fields for a book of one's own.
const step = ref<'search' | 'scan' | 'details' | 'edit' | 'type'>(waiting ? 'type' : 'search')
const title = computed(() => {
  if (step.value === 'search') return 'Add a book'
  if (step.value === 'scan') return 'Scan the barcode'
  return step.value === 'type' ? 'Type in a book' : 'Add this book'
})
const isForm = computed(() => step.value !== 'search' && step.value !== 'scan')

const searchText = ref(waiting?.searchText ?? '')
const noDetails = { title: '', author: '', isbn: '', pages: '' }
/** The result that the user has clicked, and its details as the user has changed them. */
const chosen = ref<FoundBook>()
const found = ref({ ...noDetails })
/** Undefined until the user changes the field. Until then, it shows the ISBN from the search. */
const ownIsbn = ref(waiting?.isbn)
const searchedIsbn = computed(() => (readIsbn(searchText.value) ? searchText.value.trim() : ''))
const typedIsbn = computed({
  get: () => ownIsbn.value ?? searchedIsbn.value,
  set: (isbn) => (ownIsbn.value = isbn),
})
const typed = ref({
  title: waiting?.title ?? '',
  author: waiting?.author ?? '',
  isbn: typedIsbn,
  pages: waiting?.pages ?? '',
})
const details = computed(() => (step.value === 'type' ? typed.value : found.value))
// These stay the same when the user goes back and chooses another edition.
const own = ref<OwnDetails>({ ...(waiting?.own ?? noOwnDetails) })
/** For a book that is typed in. */
const bought = shallowRef<BoughtCover | undefined>(waiting?.cover)
const list = ref<'shelf' | 'wishlist'>(waiting?.list ?? 'shelf')
watch(list, () => (adding.errors = {}))

const isbn = computed(() => readIsbn(found.value.isbn) ?? null)
// With the ISBN of another book, it is no longer the book that was found at Google.
const googleId = computed(() => {
  const old = chosen.value?.isbn
  return isbn.value && old && isbn.value !== old ? null : (chosen.value?.googleId ?? null)
})
// The cover depends only on these two, here and when the book is added.
const coverKey = computed(() => `${isbn.value} ${googleId.value}`)
const cover = ref<Cover | null>(null)
const searchingCover = ref(false)
watch(coverKey, async (key) => {
  const { coverUrl = null, isbn: oldIsbn, googleId: oldId } = chosen.value ?? {}
  const isUnchanged = isbn.value === oldIsbn && googleId.value === oldId
  // The small one from the list, until the other one is known.
  cover.value = coverUrl && isUnchanged ? { url: coverUrl, googleId: googleId.value } : null
  searchingCover.value = Boolean(isbn.value || googleId.value)
  if (!searchingCover.value) return
  await loadCover(isbn.value, googleId.value, (answer) => {
    if (coverKey.value === key) cover.value = answer
  })
  if (coverKey.value === key) searchingCover.value = false
})
const coverId = computed(() => googleId.value ?? cover.value?.googleId)

const formId = useId()
const overlay = useTemplateRef('overlay')
const search = useTemplateRef('search')
const form = useTemplateRef('form')
/** The button that led to the next step. It gets the focus again on the way back. */
let opener: HTMLElement | null

async function show(next: typeof step.value) {
  if (step.value === 'search') opener = document.activeElement as HTMLElement | null
  adding.errors = {}
  step.value = next
  await nextTick()
  overlay.value!.startAgain()
  const { author } = details.value
  if (next === 'edit' && !author) form.value!.querySelector<HTMLElement>('[name="author"]')!.focus()
  else if (next === 'edit' || next === 'type') form.value!.querySelector('input')!.focus()
}

function choose(book: FoundBook) {
  // The user has gone on before a scanned book was found.
  if (step.value !== 'search') return
  const { title, author, isbn, pages } = book
  chosen.value = book
  found.value = { title, author, isbn: isbn ?? '', pages: pages ? String(pages) : '' }
  // Without an author, the book cannot be added as it is.
  void show(author ? 'details' : 'edit')
}

async function goBack() {
  if (step.value === 'edit' && found.value.author) return show('details')
  step.value = 'search'
  await nextTick()
  opener?.focus()
  // The results were gone after making a cover. If they are here again already, this does nothing.
  if (waiting) search.value!.search()
}

const router = useRouter()
/** Leads to the page on which the user makes a cover, and keeps everything here until they are back. */
function createCover() {
  const { title, author, pages } = typed.value
  return createCoverForForm(router, {
    searchText: searchText.value,
    title,
    author,
    isbn: ownIsbn.value,
    pages,
    own: { ...own.value },
    list: list.value,
    cover: bought.value,
  })
}

async function searchScanned(isbn: string) {
  searchText.value = isbn
  step.value = 'search'
  await nextTick()
  // Not the search field, as it would open the keyboard.
  overlay.value!.startAgain()
  search.value!.searchScanned()
}

async function typeIsbn() {
  step.value = 'search'
  await nextTick()
  search.value!.$el.querySelector('input').focus()
}

const room = inject(roomCheck, undefined)
const adding = reactive(
  useSending(async () => {
    const isTyped = step.value === 'type'
    const book = { ...details.value, googleId: isTyped ? null : googleId.value }
    const cover = isTyped ? bought.value?.id : undefined
    // What is missing in the form comes first. The backend says it.
    if (list.value === 'shelf' && isVisible(book.title) && isVisible(book.author)) {
      const noRoom = await room?.forNew(Number(book.pages) || null)
      if (noRoom) return noRoom
    }
    const errors =
      list.value === 'shelf'
        ? await addBook({ ...book, ...own.value, cover }, (added) => (isClosed ? addLate?.(added) : emit('added', added)))
        : await addWish(book, (wish) => emit('wished', wish))
    const isInFields = errors && (errors.title || errors.author || errors.isbn || errors.pages)
    if (isInFields && step.value === 'details') step.value = 'edit'
    return errors
  }),
)

const isFull = computed(() => isShelfFull && list.value === 'shelf')

const pagesText = computed(() => {
  const { pages } = found.value
  return pages && (pages === '1' ? '1 page' : `${pages} pages`)
})
</script>

<template>
  <AppOverlay
    ref="overlay"
    :title="title"
    :steady="step === 'search'"
    :can-go-back="step !== 'search'"
    @close="emit('close')"
    @back="goBack"
  >
    <!-- Stays in the page, so that the results are still there on the way back. -->
    <BookSearch v-show="step === 'search'" ref="search" v-model="searchText" @choose="choose" @scan="show('scan')" />
    <BarcodeScanner v-if="step === 'scan'" @found="searchScanned" @type="typeIsbn" />

    <form v-if="isForm" :id="formId" ref="form" class="book" novalidate @submit.prevent="adding.send">
      <!-- Stays in the page while the details are edited, so that the cover is not loaded again. -->
      <div v-if="step !== 'type'" v-show="step === 'details'" class="details">
        <div class="picture">
          <BookCover :key="coverKey" :title="found.title" :url="cover?.url ?? null" :searching="searchingCover" />
        </div>
        <div class="text">
          <strong>{{ found.title }}</strong>
          <span class="author">{{ found.author }}</span>
          <small v-if="isbn">{{ isbnText(isbn) }}</small>
          <small v-if="pagesText">{{ pagesText }}</small>
          <AppButton variant="outlined" @click="show('edit')">Edit</AppButton>
        </div>
      </div>
      <BookFields v-if="step !== 'details'" v-model="details" :errors="adding.errors" />
      <GoogleNote v-if="step !== 'type' && coverId">
        <GoogleLink :id="coverId" :title="found.title" />
      </GoogleNote>
      <NewCover v-if="step === 'type' && list === 'shelf'" v-model="bought" :book="typed" :create="createCover" />
      <ListSwitch v-model="list" :class="{ early: step === 'details' }" />
      <OwnFields v-if="list === 'shelf'" v-model="own" :errors="adding.errors" />
    </form>

    <template #footer>
      <div v-show="step === 'search'" class="footer">
        <div class="type">
          <span>Can’t find your book?</span>
          <AppButton variant="outlined" @click="show('type')">Type it in</AppButton>
        </div>
      </div>
      <div v-if="isForm" class="footer add">
        <AppButton type="submit" :form="formId" :disabled="adding.sending || isFull">Add to {{ list }}</AppButton>
        <p v-if="isFull || adding.errors.form" class="error" role="alert">
          {{ isFull ? shelfFull : adding.errors.form }}
        </p>
      </div>
    </template>
  </AppOverlay>
</template>

<style scoped>
.book {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
}

.details {
  display: flex;
  gap: 20px;
}

.picture {
  width: 108px;
  flex: none;
}

.text {
  display: grid;
  min-width: 0;
  align-content: center;
  justify-items: start;
  line-height: 1.35;
}

strong {
  font-size: 1.25rem;
  line-height: 1.2;
}

strong,
.author {
  overflow-wrap: anywhere;
}

.author {
  margin-top: 4px;
}

small {
  color: var(--color-text-muted);
  font-size: 0.875rem;
  white-space: nowrap;
}

.text button {
  min-height: 44px;
  margin-top: 10px;
  padding-inline: 20px;
}

.footer {
  /* At the bottom, also below a short list. */
  margin-top: auto;
  padding: 0 24px;
}

.type {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 0 24px;
  border-top: 1px solid var(--color-surface-hover);
  color: var(--color-text-muted);
  font-size: 0.9375rem;
  gap: 16px;
}

.type button {
  flex: none;
}

.add {
  display: grid;
  padding: 14px 24px 20px;
  border-top: 1px solid var(--color-surface-hover);
  gap: 12px;
}

.error {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
  text-align: center;
}

@media (max-width: 600px) {
  .picture {
    width: 92px;
  }
}

/* Low screens have no room for both, and with a full shelf the switch is what the user needs. */
@media (max-height: 500px) {
  .early {
    order: -1;
  }
}

/* An ISBN fits next to it in one line. */
@media (max-width: 350px) {
  .details {
    gap: 14px;
  }

  .picture {
    width: 72px;
  }
}
</style>
