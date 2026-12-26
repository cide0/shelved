<script setup lang="ts">
import { computed, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { maxBooks, shelfFull, type Book } from '../../shared/books.ts'
import type { Person } from '../../shared/friends.ts'
import { addedOnVisit, loadBooks } from './books.ts'
import AddBookOverlay from './components/AddBookOverlay.vue'
import IconButton from './components/IconButton.vue'
import InputField from './components/InputField.vue'
import MenuBar from './components/MenuBar.vue'
import OakShelf from './components/OakShelf.vue'
import SearchIcon from './components/SearchIcon.vue'
import ShelfBooks from './components/ShelfBooks.vue'
import UserPicture from './components/UserPicture.vue'
import ZoomArea from './components/ZoomArea.vue'
import { isPhone } from './device.ts'
import { visitShelf } from './friends.ts'
import { matches, wordsOf } from './matching.ts'
import { useSavingMoves } from './savingMoves.ts'
import { user } from './session.ts'
import { applyPoses, findPlaces, placesAfterEdit, placesWithout, type Poses } from './standing.ts'

const { id } = defineProps<{
  /** From the address: whose shelf it is. */
  id?: string
}>()
// Not computed, as the page is made anew for each shelf, and stays the same while the user logs out.
const isVisit = id !== undefined && Number(id) !== user.value?.id
const router = useRouter()

const area = useTemplateRef('area')
const shelfBooks = useTemplateRef('shelfBooks')

const books = shallowRef<Book[]>([])
const loaded = ref(false)
const failed = ref(false)
/** The friend whose shelf it is. */
const owner = shallowRef<Person>()
/** Says that there is no shelf here that the user may see. */
const missing = ref<string>()
/** The new book stays highlighted until the next one is added. */
const added = shallowRef<Book>()

async function load() {
  const errors = isVisit
    ? await visitShelf(id!, (shelf) => {
        owner.value = shelf.owner
        showBooks(shelf.books)
      })
    : await loadBooks((list) => {
        showBooks(list)
        added.value = addedOnVisit.value
        addedOnVisit.value = undefined
      })
  missing.value = errors?.shelf
  failed.value = Boolean(errors && !errors.shelf)
}

const { failed: savingFailed, save } = useSavingMoves()

/** Books without a place get one. */
function showBooks(list: Book[]) {
  books.value = list
  loaded.value = true
  move(findPlaces(list))
}

function move(poses: Poses) {
  if (!poses.size) return
  books.value = applyPoses(books.value, poses)
  // The places of a friend's books are only shown. Their own browser saves them.
  if (!isVisit) void save(poses)
}

void load()

const search = ref('')
/** The ids of the books that match, or nothing without a search. */
const found = computed(() => {
  const words = wordsOf(search.value)
  if (!words.length || !loaded.value) return
  return new Set(books.value.filter((book) => matches(book, words)).map(({ id }) => id))
})

watch([search, loaded], () => {
  shelfBooks.value?.letGo()
  const poses = books.value.flatMap(({ id, pose }) => (pose && found.value?.has(id) ? [pose] : []))
  area.value?.reveal(...poses)
})

/** Esc first puts back a book that is still being dragged. */
function endSearch() {
  if (!shelfBooks.value?.held) search.value = ''
}

/** Enter closes the keyboard of a phone, which covers a part of the shelf. */
function submitSearch() {
  if (isPhone()) (document.activeElement as HTMLElement | null)?.blur()
}

/** Something that is only shown for a moment. */
function useMoment(time: number) {
  const isOn = ref(false)
  let timer: ReturnType<typeof setTimeout> | undefined
  function set(on: boolean) {
    isOn.value = on
    clearTimeout(timer)
    if (on) timer = setTimeout(() => (isOn.value = false), time)
  }
  return [isOn, set] as const
}

const [hasNoRoom, setNoRoom] = useMoment(2600)
const [isFull, setFull] = useMoment(5000)

/** A short message on top of the shelf. */
const note = computed(() => {
  if (savingFailed.value) return 'Your last changes aren’t saved yet. The app keeps trying.'
  if (hasNoRoom.value) return 'Not enough room here.'
  return found.value?.size === 0 ? 'No matching books' : ''
})

function showWhole() {
  shelfBooks.value?.letGo()
  area.value?.showWhole()
}

const adding = ref(false)
function openAdding() {
  shelfBooks.value?.letGo()
  // On a visit, only the backend knows whether the own shelf is full.
  if (!isVisit && books.value.length >= maxBooks) return setFull(true)
  adding.value = true
}

function showNew(book: Book) {
  adding.value = false
  if (isVisit) {
    addedOnVisit.value = book
    return void router.push('/')
  }
  added.value = book
  search.value = ''
  showBooks([...books.value, book])
  // It may be somewhere else than where the user has zoomed in.
  area.value?.showWhole()
}

/** Its place is only known here for sure, as the last move may not be saved yet. */
function showEdited(edited: Book) {
  const old = books.value.find(({ id }) => id === edited.id)
  if (!old) return
  const book = { ...edited, pose: old.pose }
  const poses = placesAfterEdit(books.value, book)
  books.value = books.value.map((other) => (other === old ? book : other))
  move(poses)
}

function remove(id: number) {
  books.value = books.value.filter((book) => book.id !== id)
  if (added.value?.id === id) added.value = undefined
  move(placesWithout(books.value))
}

/** Anywhere but on the shelf, it takes the highlight of a book away. */
function press(event: PointerEvent) {
  setFull(false)
  if (!(event.target as Element).closest('.view')) shelfBooks.value?.letGo()
}
</script>

<template>
  <!-- A pinch on a trackpad arrives as a wheel with Ctrl. It only zooms the shelf, never the page. -->
  <div class="page" @wheel.ctrl.prevent @pointerdown="press">
    <MenuBar @home="showWhole">
      <div class="add">
        <IconButton variant="accent" label="Add a book" @click="openAdding">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" />
          </svg>
        </IconButton>
        <p v-if="isFull" class="full" role="alert">{{ shelfFull }}</p>
      </div>
    </MenuBar>
    <main v-if="missing" class="missing">
      <h1>No shelf here</h1>
      <p role="alert">{{ missing }}</p>
      <RouterLink to="/">Go to your shelf</RouterLink>
    </main>
    <main v-else>
      <div class="row">
        <div v-if="isVisit" class="title friend">
          <template v-if="owner">
            <UserPicture class="picture" :user="owner" :size="36" />
            <h1>{{ owner.username }}’s shelf</h1>
          </template>
        </div>
        <div v-else class="title">
          <h1>Your shelf</h1>
          <p v-if="loaded" class="count">
            <span aria-hidden="true">{{ books.length }} / {{ maxBooks }}</span>
            <span class="hidden">{{ books.length }} of {{ maxBooks }} books</span>
          </p>
        </div>
        <form class="search" role="search" @submit.prevent="submitSearch">
          <InputField
            v-model="search"
            label="Search title or author"
            label-hidden
            clearable
            placeholder="Search title or author"
            name="search"
            autocomplete="off"
            spellcheck="false"
            enterkeyhint="search"
            maxlength="200"
            @keydown.esc="endSearch"
          >
            <template #icon><SearchIcon /></template>
          </InputField>
        </form>
      </div>
      <p v-if="failed" class="error" role="alert">
        {{ isVisit ? 'This shelf' : 'Your books' }} can’t be loaded. Reload the page to try again.
      </p>
      <p class="hidden" role="status">{{ added && `“${added.title}” is on your shelf now.` }}</p>
      <ZoomArea
        ref="area"
        class="view"
        :grab="(...press) => Boolean(shelfBooks?.grab(...press))"
        :locked="Boolean(shelfBooks?.held)"
        @change="shelfBooks?.unlight()"
        @tap="shelfBooks?.tap($event)"
      >
        <OakShelf>
          <ShelfBooks
            ref="shelfBooks"
            :books="books"
            :read-only="isVisit"
            :added="added?.id"
            :found="found"
            :area="area"
            @move="move"
            @full="setNoRoom(true)"
            @edited="showEdited"
            @deleted="remove"
          />
        </OakShelf>
      </ZoomArea>
      <p class="note" role="status">{{ note }}</p>
    </main>
    <AddBookOverlay v-if="adding" @close="adding = false" @added="showNew" />
  </div>
</template>

<style scoped>
.page {
  display: flex;
  height: 100dvh;
  min-height: 240px;
  flex-direction: column;
  /* Fingers do not zoom the page either. */
  touch-action: pan-x pan-y;
}

.add {
  position: relative;
}

/* In the same dark box as other texts on top of the page. On phones, it just fits above "Your shelf". */
.full {
  position: absolute;
  z-index: 1;
  top: calc(100% + 2px);
  left: 50%;
  width: max-content;
  margin: 0;
  padding: 6px 12px;
  border-radius: 8px;
  background: var(--color-surface-raised);
  box-shadow: 0 2px 8px color-mix(in srgb, var(--color-shadow) 60%, transparent);
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
  pointer-events: none;
  translate: -50%;
}

main {
  position: relative;
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  margin: 0 8px 8px;
  overflow: hidden;
  border-radius: 12px;
  background: var(--color-surface);
}

.row {
  display: flex;
  min-height: 48px;
  align-items: center;
  justify-content: space-between;
  margin: 24px 28px 16px;
  gap: 16px;
}

.title {
  display: flex;
  flex: none;
  align-items: center;
  gap: 12px;
}

h1 {
  margin: 0;
  font-size: 1.75rem;
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.1;
}

/* Very long names take a second line instead of pushing the search away. */
.friend {
  min-width: 0;
  min-height: 36px;
  flex: 0 1 auto;
}

.friend + .search {
  flex-shrink: 0;
}

.friend h1 {
  min-width: 0;
  overflow-wrap: anywhere;
}

.missing {
  align-items: center;
  justify-content: center;
  padding: 24px;
  text-align: center;
}

.missing p {
  max-width: 420px;
  margin: 12px 0 24px;
  color: var(--color-text-muted);
}

/* Looks like the other buttons, but is a link. */
.missing a {
  padding: 13px 24px;
  border-radius: 24px;
  background: var(--color-accent);
  color: var(--color-on-accent);
  font-weight: 700;
  line-height: 22px;
  text-decoration: none;
}

.missing a:focus-visible {
  outline-offset: 3px;
}

@media (hover: hover) {
  .missing a:hover {
    background: color-mix(in srgb, var(--color-accent), var(--color-text) 20%);
  }
}

.count {
  position: relative;
  margin: 0;
  padding: 0 10px;
  border-radius: 13px;
  background: var(--color-surface-raised);
  color: var(--color-text-muted);
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 26px;
  white-space: nowrap;
}

.search {
  flex: 0 1 320px;
}

.error {
  margin: 0 28px 16px;
  color: var(--color-danger);
}

.view {
  flex: 1;
}

.note {
  position: absolute;
  /* Above the button that lays a book down. */
  z-index: 1;
  bottom: 20px;
  left: 50%;
  width: max-content;
  max-width: calc(100% - 32px);
  margin: 0;
  padding: 12px 20px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  box-shadow: 0 16px 40px color-mix(in srgb, var(--color-shadow) 60%, transparent);
  font-weight: 600;
  line-height: 1.4;
  pointer-events: none;
  text-align: center;
  translate: -50%;
}

/* Still there for screen readers, which only read out changes of what they know. */
.note:empty {
  padding: 0;
  box-shadow: none;
}

@media (max-width: 759px), (max-height: 500px) {
  .row {
    margin: 20px 16px 12px;
  }

  h1 {
    font-size: 1.5rem;
  }

  .error {
    margin: 0 16px 12px;
    text-align: center;
  }
}

@media (max-height: 500px) {
  .row {
    margin-block: 10px 6px;
  }

  .search {
    flex-basis: 280px;
  }
}

/* A phone that is held sideways has room for one row, but not for two. */
@media (max-width: 599px), (max-width: 759px) and (min-height: 501px) {
  .row {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
  }

  .title {
    justify-content: center;
  }

  .search {
    flex: none;
  }
}
</style>
