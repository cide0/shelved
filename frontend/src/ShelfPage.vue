<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, provide, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import type { FormErrors } from '../../shared/accounts.ts'
import { maxBooks, type Book } from '../../shared/books.ts'
import type { Person } from '../../shared/friends.ts'
import { plainShelf, type Pose, type ShelfLook } from '../../shared/shelf.ts'
import type { Wish } from '../../shared/wishes.ts'
import { useBookActions } from './bookActions.ts'
import { bookProgress, useProgress } from './bookmarks.ts'
import { addedOnVisit, loadBooks, saveMoves } from './books.ts'
import { distantLoanNews, loanNews, useBorrowing } from './borrowing.ts'
import AddBookOverlay from './components/AddBookOverlay.vue'
import BesideTitle from './components/BesideTitle.vue'
import BookListOverlay from './components/BookListOverlay.vue'
import ColorPanel from './components/ColorPanel.vue'
import GiftIcon from './components/GiftIcon.vue'
import IconButton from './components/IconButton.vue'
import InputField from './components/InputField.vue'
import ListIcon from './components/ListIcon.vue'
import MenuBar from './components/MenuBar.vue'
import SearchIcon from './components/SearchIcon.vue'
import ShelfBooks from './components/ShelfBooks.vue'
import ShelfFrame from './components/ShelfFrame.vue'
import StarIcon from './components/StarIcon.vue'
import TopBooksOverlay from './components/TopBooksOverlay.vue'
import UserPicture from './components/UserPicture.vue'
import WishlistOverlay from './components/WishlistOverlay.vue'
import ZoomArea from './components/ZoomArea.vue'
import { freeCoverOf } from './covers.ts'
import { gapsAround, shelfCrowded, spaceWith, widestPlace } from './decorating.ts'
import { isCalm, isPhone, isUpright } from './device.ts'
import { visitShelf } from './friends.ts'
import { matches, wordsOf } from './matching.ts'
import { change, changeColor, expectShelf, holdPlaces, ownShelf, shelfNews } from './ownShelf.ts'
import { waitingBook } from './makingCovers.ts'
import { roomCheck } from './room.ts'
import { useSavingMoves } from './savingMoves.ts'
import { user } from './session.ts'
import {
  applyPoses,
  crowdedOut,
  findPlaces,
  hasPlace,
  isCrowdedAfterEdit,
  isCrowdedFor,
  placesAfterEdit,
  placesWithout,
  standingBooks,
  type Poses,
} from './standing.ts'
import { overhangOf } from './shelf.ts'
import { useTopBooks } from './topBooks.ts'
import { useDecorations } from './useDecorations.ts'
import { useDog } from './useDog.ts'

const { id } = defineProps<{
  /** From the address: whose shelf it is. */
  id?: string
}>()
// Not computed, as the page is made anew for each shelf, and stays the same while the user logs out.
const isVisit = id !== undefined && Number(id) !== user.value?.id
const router = useRouter()

const area = useTemplateRef('area')
const shelfBooks = useTemplateRef('shelfBooks')
const frame = useTemplateRef('frame')
const bookList = useTemplateRef('bookList')

const books = shallowRef<Book[]>([])
const loaded = ref(false)
const failed = ref(false)
/** The friend whose shelf it is. */
const owner = shallowRef<Person>()
const borrowing = useBorrowing()

const {
  friendShelf,
  shelf: knownLook,
  decorations,
  space,
  failed: placingFailed,
  move: moveDecorations,
  repair,
} = useDecorations(isVisit, () => standingBooks(books.value))
const { dog, failed: dogFailed, move: moveDog } = useDog(knownLook)
/** The color that the user is trying out, as long as the panel for it is open. */
const tried = ref<string>()
const look = computed<ShelfLook>(() => {
  const { type, color, sections, tops } = knownLook.value ?? plainShelf
  return { type, color: tried.value ?? color, sections, tops }
})
const overhang = computed(() => overhangOf(look.value))
/** Says that there is no shelf here that the user may see. */
const missing = ref<string>()
/** The book that was added last. */
const added = shallowRef<Book>()
/** The ids of new books, as long as they have a frame. The next click or tap takes the frames away. */
const framed = ref<number[]>([])
function showAsNew(...news: Book[]) {
  added.value = news.at(-1) ?? added.value
  framed.value = [...framed.value, ...news.map(({ id }) => id)]
}

/** Changes with every book that is added, edited or deleted here. */
let changes = 0
let loads = 0

const { ids: topIds, saving: savingTop, show: showTop, change: changeTop } = useTopBooks(() => changes++)

const poses = () => books.value.flatMap(({ pose }) => pose ?? [])

/** The user has something in their hands, which has to stay as it is. */
const isBusy = () =>
  Boolean(shelfBooks.value?.held || shelfBooks.value?.isOpen || isTopOpen.value || bookList.value?.isBusy)
/** Something has happened somewhere else, and the shelf doesn't show it yet. */
const isBehind = ref(false)

/** If it is `distant`, the user doesn't expect it. Then nothing changes while they are busy, and it is loaded again later. */
async function load(distant = false) {
  const before = changes
  const own = ++loads
  const isOld = () => own !== loads || before !== changes
  const isInTheWay = () => distant && own === loads && isBusy() && (isBehind.value = true)
  const takeOver = expectShelf()
  const errors = isVisit
    ? await visitShelf(id!, (shelf) => {
        if (isInTheWay() || isOld()) return
        owner.value = shelf.owner
        borrowing.set(shelf.borrowing)
        friendShelf.value = shelf.shelf
        showTop(shelf.topBooks)
        showBooks(shelf.books)
      })
    : await loadBooks(({ books, shelf, topBooks }) => {
        if (isInTheWay()) return
        takeOver(shelf)
        holdPlaces({ moveDecorations, moveDog, poses })
        if (isOld()) return
        showTop(topBooks)
        showBooks(keepPlaces(books))
        showAsNew(...addedOnVisit.value.filter((book) => books.some(({ id }) => id === book.id)))
        addedOnVisit.value = []
      })
  // A newer answer is on its way, or needed as something else has changed the shelf since then.
  if (own !== loads || isInTheWay()) return
  if (isOld()) return load(distant)
  missing.value = errors?.shelf
  failed.value = Boolean(errors && !errors.shelf && !loaded.value)
}

/** The book as it was here until now. A borrowed one has another id after it was given back. */
const oldOf = ({ id, returnedFrom }: Book) =>
  books.value.find((old) => old.id === id) ?? books.value.find((old) => old.id === returnedFrom)

/**
 * Takes over everything but the places, as the last moves may not be saved yet. Only a book with another
 * size gets the place that belongs to it.
 */
function keepPlaces(list: Book[]): Book[] {
  const renamed: Poses = new Map()
  const kept = list.map((book) => {
    const old = oldOf(book)
    // The same book may have been borrowed again, and is there twice then.
    const isOther = old?.id !== book.id && list.some(({ id }) => id === old?.id)
    if (!old || isOther || old.pages !== book.pages || old.height !== book.height) return book
    if (old.id !== book.id && old.pose) renamed.set(book.id, old.pose)
    return { ...book, pose: old.pose }
  })
  // The last move may still be on its way with the old id.
  if (renamed.size) void save(renamed)
  return kept
}

watch(loanNews, () => {
  // Whatever is in the user's hand belongs to the books as they were.
  if (shelfBooks.value?.held) shelfBooks.value.letGo()
  void load()
})

watch(distantLoanNews, () => (isBehind.value = true))
watch(
  () => isBehind.value && !isBusy(),
  (isReady) => {
    if (!isReady) return
    isBehind.value = false
    void load(true)
  },
)

const { failed: savingFailed, save } = useSavingMoves<Pose>((poses) => change(saveMoves(poses)))

/** Books without a place get one. */
function showBooks(list: Book[]) {
  books.value = list
  loaded.value = true
  repair()
  move(findPlaces(list, space.value))
}

// There may be more room now, also for borrowed books that had no place until now.
watch([() => look.value.sections, () => look.value.tops, decorations], () => {
  if (!loaded.value) return
  repair()
  if (books.value.some((book) => !hasPlace(book, look.value))) move(findPlaces(books.value, space.value))
})

/** What was new stays, but if an extension is put away, the one before it doesn't arrive again. */
watch(
  () => look.value.sections,
  (now, before) => {
    if (now < before) isExtended.value = false
  },
)

const isFull = computed(() => books.value.length >= maxBooks(look.value))
/** Books that came by themselves may have no place, only because of the decorations. */
const isCrowded = computed(
  () =>
    !isVisit &&
    books.value.length <= maxBooks(look.value) &&
    crowdedOut(books.value, space.value).size > 0,
)

provide(roomCheck, {
  async forNew(pages) {
    if (!isVisit) {
      const isCrowded = loaded.value && !isFull.value && isCrowdedFor(pages, books.value, space.value)
      return isCrowded ? { form: shelfCrowded } : undefined
    }
    // The own shelf is not here, so it is loaded only for this. A full one is refused by the backend.
    let errors: FormErrors | undefined
    await loadBooks(({ books, shelf }) => {
      const isFull = books.length >= maxBooks(shelf)
      if (!isFull && isCrowdedFor(pages, books, spaceWith(shelf, shelf.decorations))) errors = { form: shelfCrowded }
    })
    return errors
  },
  forEdited: (book, pages) =>
    isCrowdedAfterEdit(books.value, { ...book, pages }, space.value) ? { form: shelfCrowded } : undefined,
})

function move(poses: Poses) {
  if (!poses.size) return
  books.value = applyPoses(books.value, poses)
  // The places of a friend's books are only shown. Their own browser saves them.
  if (!isVisit) void save(poses)
}

void load()

/** After a cover was made for a book, or not, it is in the middle of the screen again. */
watch(loaded, async () => {
  const id = waitingBook.value
  waitingBook.value = undefined
  if (isVisit || id === undefined) return
  await nextTick()
  shelfBooks.value?.takeOutById(id)
})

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

const message = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
/** Only for a moment. */
function say(text: string, time = 2600) {
  message.value = text
  clearTimeout(timer)
  timer = setTimeout(() => (message.value = ''), time)
}

/** A short message on top of the shelf. */
const note = computed(() => {
  const isUnsaved = savingFailed.value || placingFailed.value || dogFailed.value
  if (isUnsaved) return 'Your last changes aren’t saved yet. The app keeps trying.'
  if (message.value) return message.value
  if (found.value?.size === 0) return 'No matching books'
  return isCrowded.value ? shelfCrowded : ''
})

function showStart() {
  shelfBooks.value?.letGo()
  area.value?.showStart()
}

const isExtended = ref(false)
/** The compartment of the small shelf that was just bought. */
const newTop = ref<number>()

/** What was just placed from the shop: the id of a decoration, or the dog. */
const arrived = ref<number | 'dog'>()
/** It first stands in the widest gap, and the user drags it from there. */
async function placeDecoration(id: number) {
  const decoration = decorations.value.find((other) => other.id === id)
  if (!decoration) return
  const place = widestPlace(gapsAround(decoration, decorations.value, standingBooks(books.value), look.value))
  if (!place) return say('There is not enough space on your shelf right now. You can place it later in the shop.', 4200)
  arrived.value = id
  moveDecorations(new Map([[id, place]]))
  say('Drag it to where you want it.', 4200)
  await nextTick()
  area.value?.flyToStart()
}

/** A new one has its place already, and one that was put away gets its old one back. */
async function placeDog() {
  const known = ownShelf.value!.dog
  if (!known) return
  if (known.away) moveDog({ ...known, away: false })
  arrived.value = 'dog'
  say(`${isPhone() ? 'Tap' : 'Click'} the dog to wake it.`, 4200)
  await nextTick()
  area.value?.flyToStart()
}

const sayPutAway = () => say('You can place it again in the shop.', 4200)
function putAway(id: number) {
  moveDecorations(new Map([[id, null]]))
  sayPutAway()
}
function putDogAway() {
  moveDog({ ...dog.value!, away: true })
  sayPutAway()
}

/** Something was bought or changed in the shop, which always shows it on the own shelf. */
watch([shelfNews, loaded], async () => {
  const news = shelfNews.value
  if (!news) return
  if (isVisit) return void router.push('/')
  if (!loaded.value || !ownShelf.value) return
  shelfNews.value = undefined
  shelfBooks.value?.letGo()
  tried.value = undefined
  if (typeof news === 'object' && 'decoration' in news) return placeDecoration(news.decoration)
  if (news === 'dog') return placeDog()
  const { type, color } = ownShelf.value
  if (news === 'section' || typeof news === 'object') {
    if (news === 'section') isExtended.value = true
    else newTop.value = news.top
    say(`Your shelf now has room for ${maxBooks(ownShelf.value)} books.`, 4200)
    await nextTick()
    return area.value?.flyToStart()
  }
  if (news === 'type' && !isCalm()) frame.value?.$el.animate([{ opacity: 0.15 }, { opacity: 1 }], 450)
  if (type === 'plastic') tried.value = color
})

async function saveColor() {
  const color = tried.value!
  const saving = color === ownShelf.value?.color ? undefined : changeColor(color)
  tried.value = undefined
  const errors = await saving
  if (errors) say(errors.form ?? 'The color can’t be saved right now.', 4200)
}

const adding = ref(false)
function openAdding() {
  shelfBooks.value?.letGo()
  adding.value = true
}

const isTopOpen = ref(false)
function openTop() {
  shelfBooks.value?.letGo()
  savingTop.errors = {}
  isTopOpen.value = true
}

const isListOpen = ref(false)
function openList() {
  shelfBooks.value?.letGo()
  isListOpen.value = true
}

/** From the top 5 or the list to its place on the shelf, where it is taken out as if it had been clicked there. */
async function openFromOverlay({ id, title }: Book, byKeyboard: boolean) {
  isTopOpen.value = isListOpen.value = false
  // The overlay first gives the focus back.
  await nextTick()
  // A click on the shelf takes it away too. Otherwise, its frame would appear when Esc puts the book back.
  if (!byKeyboard) (document.activeElement as HTMLElement | null)?.blur()
  if (!shelfBooks.value?.takeOutById(id, byKeyboard)) say(`There is no place for “${title}” on the shelf right now.`, 4200)
}

/** The wishlist that is open: the one of a friend, or the own one, maybe with a book that was just added. */
const wishlist = shallowRef<{ friend?: Person; added?: Wish }>()
function openWishlist(what: typeof wishlist.value = {}) {
  shelfBooks.value?.letGo()
  adding.value = false
  wishlist.value = what
}

let isGone = false
onUnmounted(() => (isGone = true))
/** The user may have closed the window and be doing something else, so the book only appears on the shelf. */
function addLate(book: Book) {
  // The own shelf loads its books when it is opened.
  if (isVisit) return void (addedOnVisit.value = [...addedOnVisit.value, book])
  if (isGone) return
  showAsNew(book)
  changes++
  showBooks([...books.value, book])
}

/** From the wishlist, which stays open on top of the shelf. */
function showNew(book: Book) {
  addLate(book)
  if (isVisit) return
  search.value = ''
  // It may be somewhere else than where the user has zoomed in.
  area.value?.showStart()
}

function showAdded(book: Book) {
  adding.value = false
  showNew(book)
  if (isVisit) void router.push('/')
}

/** Its place is only known here for sure, as the last move may not be saved yet. */
function showEdited(edited: Book) {
  const old = oldOf(edited)
  if (!old) return
  if (old.id !== edited.id) {
    changes++
    return showBooks(keepPlaces(books.value.map((other) => (other === old ? edited : other))))
  }
  const book = { ...edited, pose: old.pose }
  const poses = placesAfterEdit(books.value, book, space.value)
  changes++
  // Its cover may have been on another one until now.
  books.value = freeCoverOf(book, books.value.map((other) => (other === old ? book : other)))
  move(poses)
}

const find = (id: number) => books.value.find((book) => book.id === id)
if (!isVisit) provide(bookProgress, useProgress({ find, show: showEdited }))
/** They are not in the list, so that what is still being saved when it is closed also arrives on the shelf. */
const actions = useBookActions({
  friend: isVisit ? Number(id) : undefined,
  borrowing,
  find,
  show: showEdited,
  remove,
})

function remove(id: number) {
  changes++
  books.value = books.value.filter((book) => book.id !== id)
  if (added.value?.id === id) added.value = undefined
  move(placesWithout(books.value, space.value))
}

/** Anywhere but on the shelf, it takes the highlight of a book away. */
function press(event: PointerEvent) {
  if (!(event.target as Element).closest('.view')) shelfBooks.value?.letGo()
}

/** The latest press with the mouse or one finger, and which books had a frame at that time. */
let pressed: { framed: number[]; x: number; y: number; onShelf: boolean } | undefined
function notePress({ target, isPrimary, button, clientX: x, clientY: y }: PointerEvent) {
  const onShelf = target instanceof Element && Boolean(target.closest('.view'))
  // The new books are behind the wishlist, so the user hasn't seen them yet.
  pressed = isPrimary && !button && !wishlist.value ? { framed: framed.value, x, y, onShelf } : undefined
}
/** A book that has only appeared during the press keeps its frame. */
function endFrame() {
  framed.value = framed.value.filter((id) => !pressed?.framed.includes(id))
}
/** Not by a click, as phones send none for a mere text. On the shelf, only the taps count, see ZoomArea. */
function release({ clientX, clientY }: PointerEvent) {
  if (pressed && !pressed.onShelf && Math.hypot(clientX - pressed.x, clientY - pressed.y) < 10) endFrame()
}
/** Only a click with the keyboard has no detail. */
const click = ({ detail }: MouseEvent) => void (detail || wishlist.value || (framed.value = []))
// Something is carried, which is not a tap.
watch(() => shelfBooks.value?.held, (held) => held && endFrame())
// Overlays are not always inside of the page, and some clicks are stopped on their way.
onMounted(() => {
  window.addEventListener('pointerdown', notePress, true)
  window.addEventListener('pointerup', release, true)
  window.addEventListener('click', click, true)
})
onUnmounted(() => {
  window.removeEventListener('pointerdown', notePress, true)
  window.removeEventListener('pointerup', release, true)
  window.removeEventListener('click', click, true)
})
</script>

<template>
  <!-- A pinch on a trackpad arrives as a wheel with Ctrl. It only zooms the shelf, never the page. -->
  <div class="page" @wheel.ctrl.prevent @pointerdown="press">
    <MenuBar @home="showStart" @wishlist="openWishlist()">
      <IconButton variant="accent" label="Add a book" @click="openAdding">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2" />
        </svg>
      </IconButton>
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
            <UserPicture class="picture" :user="owner" :size="56" />
            <h1>{{ owner.username }}’s shelf</h1>
            <IconButton class="gift" :label="`${owner.username}’s wishlist`" @click="openWishlist({ friend: owner })">
              <GiftIcon />
            </IconButton>
          </template>
        </div>
        <div v-else class="title">
          <h1>Your shelf</h1>
          <BesideTitle v-if="loaded" class="beside">
            <p class="count">
              <span aria-hidden="true">{{ books.length }} / {{ maxBooks(look) }}</span>
              <span class="hidden">{{ books.length }} of {{ maxBooks(look) }} books</span>
            </p>
          </BesideTitle>
        </div>
        <div class="find">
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
          <IconButton
            :class="{ unknown: !loaded }"
            :label="owner ? `${owner.username}’s books as a list` : 'Your books as a list'"
            @click="openList"
          >
            <ListIcon />
          </IconButton>
          <IconButton
            :class="{ unknown: !loaded }"
            :label="owner ? `${owner.username}’s top 5 books` : 'Your top 5 books'"
            @click="openTop"
          >
            <StarIcon />
          </IconButton>
        </div>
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
        :overhang="overhang"
        :starts-at-top="isUpright"
        @change="shelfBooks?.changeView()"
        @tap="(endFrame(), shelfBooks?.tap($event))"
      >
        <ShelfFrame ref="frame" v-bind="look" :is-extended="isExtended" :new-top="newTop" :has-dog="Boolean(dog)" :class="{ unknown: !knownLook && !failed }">
          <ShelfBooks
            ref="shelfBooks"
            :books="books"
            :decorations="decorations"
            :dog="dog"
            :space="space"
            :read-only="isVisit"
            :borrowing="borrowing"
            :added="framed"
            :arrived="arrived"
            :found="found"
            :area="area"
            @move="move"
            @place="moveDecorations"
            @put-away="putAway"
            @move-dog="moveDog"
            @put-dog-away="putDogAway"
            @full="say('Not enough room here.')"
            @crowded="say('There is not enough space for it here.')"
            @edited="showEdited"
            @deleted="remove"
          />
        </ShelfFrame>
      </ZoomArea>
      <ColorPanel v-if="tried" v-model="tried" class="colors" @done="saveColor" @close="tried = undefined" />
      <p class="note" :class="{ aside: dog }" role="status">{{ note }}</p>
    </main>
    <AddBookOverlay
      v-if="adding"
      :is-shelf-full="!isVisit && isFull"
      :add-late="addLate"
      @close="adding = false"
      @added="showAdded"
      @wished="(wish) => openWishlist({ added: wish })"
    />
    <TopBooksOverlay
      v-if="isTopOpen"
      :friend="owner"
      :books="books"
      :ids="topIds"
      :error="savingTop.errors.form"
      @close="isTopOpen = false"
      @change="changeTop"
      @open="openFromOverlay"
    />
    <BookListOverlay
      v-if="isListOpen"
      ref="bookList"
      :friend="owner"
      :books="books"
      :actions="actions"
      @close="isListOpen = false"
      @open="openFromOverlay"
      @edited="showEdited"
      @deleted="remove"
    />
    <WishlistOverlay
      v-if="wishlist"
      v-bind="wishlist"
      :add-late="addLate"
      @close="wishlist = undefined"
      @shelved="showNew"
    />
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

h1,
.beside {
  font-size: 1.75rem;
  line-height: 1.1;
}

h1 {
  margin: 0;
  font-weight: 800;
  letter-spacing: -0.03em;
}

/* Very long names take a second line instead of pushing the search away. */
.friend {
  min-width: 0;
  /* As high as the picture, so that nothing moves when it arrives. */
  min-height: 56px;
  flex: 0 1 auto;
}

.friend + .find {
  flex-shrink: 0;
}

.friend h1 {
  min-width: 0;
  overflow-wrap: anywhere;
}

/* Higher than the name, but the row stays as high as it is without it. */
.gift {
  margin-block: -6px;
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
  display: flex;
  height: 26px;
  align-items: baseline;
  margin: 0;
  padding: 0 10px;
  border-radius: 13px;
  background: var(--color-surface-raised);
  color: var(--color-text-muted);
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}

/* The digits stand 18 of the 26 pixels below the top, which puts them exactly in the middle. */
.count::before {
  height: 18px;
  content: '';
}

.find {
  display: flex;
  flex: 0 1 376px;
  gap: 8px;
}

.search {
  min-width: 0;
  flex: 1;
}

.error {
  margin: 0 28px 16px;
  color: var(--color-danger);
}

.view {
  flex: 1;
}

/* Not even for a moment, a shelf looks like another one, or a list is empty that is not. */
.unknown {
  visibility: hidden;
}

.colors {
  position: absolute;
  z-index: 2;
  right: 16px;
  bottom: 16px;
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

/* The dog would be behind it. On upright phones, there is enough room below the shelf. */
@media (min-width: 760px), (max-height: 500px) {
  .aside {
    left: 16px;
    translate: none;
  }
}

@media (max-width: 759px), (max-height: 500px) {
  /* The menu bar is below it and has its own space. */
  main {
    margin: 8px 8px 0;
  }

  .row {
    margin: 20px 16px 22px;
  }

  h1,
  .beside {
    font-size: 1.5rem;
  }

  .error {
    margin: 0 16px 12px;
    text-align: center;
  }
}

/* On phones, the shelf gets smaller above or beside the panel, so that the user sees all of it. */
@media (max-width: 759px) and (min-height: 501px) {
  /* The shelf starts at the upper edge of its area and has free room below, so it can be lower. */
  .row {
    margin-bottom: 38px;
  }

  .colors {
    position: static;
    margin: 0 8px 8px;
  }
}

@media (max-height: 500px) {
  .colors {
    top: 8px;
    right: 8px;
    bottom: 8px;
  }

  .view:has(+ .colors) {
    margin-right: 316px;
  }

  .row {
    margin-block: 10px 6px;
  }

  .find {
    flex-basis: 336px;
  }

  /* The shelf needs the height more. */
  .friend {
    min-height: 44px;
  }

  .picture {
    /* The size in the template is an inline style. */
    --size: 44px !important;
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

  .find {
    flex: none;
  }
}

/* The space for the X is only needed when there is a text. */
.search :deep(input:placeholder-shown) {
  padding-right: 8px;
}

/* So that the whole placeholder fits next to the buttons. */
@media (max-width: 389px) {
  .search :deep(input)::placeholder {
    font-size: 0.875rem;
  }
}

@media (max-width: 359px) {
  .find {
    gap: 6px;
  }

  .search :deep(input) {
    padding-left: 34px;
  }

  .search :deep(svg:has(+ input)) {
    left: 10px;
  }

  .search :deep(input)::placeholder {
    font-size: 0.75rem;
  }
}

/* Between the picture and the gift, the name of a friend has little room. */
@media (max-width: 379px) {
  .friend {
    gap: 8px;
  }

  .friend h1 {
    font-size: 1.25rem;
  }

  .picture {
    /* The size in the template is an inline style. */
    --size: 44px !important;
  }
}
</style>
