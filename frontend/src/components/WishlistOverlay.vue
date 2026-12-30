<script setup lang="ts">
// The books that somebody wants to have. The dots in each row open a menu, and on phones the rows can be dragged, like
// in the list of all books.
import { computed, inject, nextTick, onUnmounted, reactive, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import type { Book } from '../../../shared/books.ts'
import type { Person } from '../../../shared/friends.ts'
import type { Gift, LinksForm, Wish } from '../../../shared/wishes.ts'
import { gift as giftIcon } from '../foundWishes.ts'
import { findOwnWishes, forgetWishes } from '../recommendations.ts'
import { useDoubleClicks } from '../removing.ts'
import { roomCheck } from '../room.ts'
import { useSending } from '../sending.ts'
import { deleteWish, giftText, loadWishes, saveLinks, setGift, shelveWish, type ListedWish } from '../wishes.ts'
import AppButton from './AppButton.vue'
import AppOverlay from './AppOverlay.vue'
import DeleteQuestion from './DeleteQuestion.vue'
import EditLinks from './EditLinks.vue'
import GoogleNote from './GoogleNote.vue'
import MenuEntry from './MenuEntry.vue'
import RowMenu from './RowMenu.vue'
import type { SwipeAction } from './SwipeRow.vue'
import WishRow from './WishRow.vue'

const { friend, added, addLate } = defineProps<{
  /** Whose wishlist it is. Without a friend, it is the user's own one. */
  friend?: Person
  /** The book that the user has just added. */
  added?: Wish
  /** Takes a book that only arrives after the window was closed, when it can't tell anything any more. */
  addLate?: (book: Book) => void
}>()
const emit = defineEmits<{
  close: []
  /** A book has moved to the shelf. The wishlist stays open. */
  shelved: [book: Book]
}>()

let isClosed = false
onUnmounted(() => (isClosed = true))

/** The newest one is at the top. */
const wishes = shallowRef<ListedWish[]>([])
const loading = reactive(useSending(() => loadWishes(friend?.id, (list) => (wishes.value = list))))
void loading.send()
if (friend) {
  forgetWishes()
  void findOwnWishes()
}

/** The book whose links are open. */
const edited = shallowRef<Wish>()
const title = computed(() => {
  if (edited.value) return 'Edit links'
  return friend ? `${friend.username}’s wishlist` : 'Wishlist'
})

const overlay = useTemplateRef('overlay')
const list = useTemplateRef('list')
const end = useTemplateRef('end')
const formId = useId()

const links = ref<LinksForm>({ amazon: '', thalia: '' })
const saving = reactive(
  useSending(() =>
    saveLinks(edited.value!.id, links.value, (saved) => {
      wishes.value = wishes.value.map((wish) => (wish.id === saved.id ? saved : wish))
      if (edited.value?.id === saved.id) showList()
    }),
  ),
)

async function edit(wish: Wish) {
  edited.value = wish
  links.value = { amazon: wish.amazon, thalia: wish.thalia }
  saving.errors = {}
  await nextTick()
  overlay.value!.startAgain()
}

const rowOf = ({ id }: Wish) => list.value?.querySelector<HTMLElement>(`[data-id="${id}"]`)

/** The focus goes back to the book whose links were open. */
function showList() {
  const wish = edited.value!
  edited.value = undefined
  void nextTick(() => rowOf(wish)?.querySelector<HTMLElement>('.open')?.focus())
}

/** The book whose menu is open. */
const opened = shallowRef<Wish>()
/** The menu asks whether the book should really be removed. */
const asking = ref(false)
function openMenu(wish: Wish) {
  delete errors.value[wish.id]
  asking.value = false
  opened.value = wish
}

// The second click of a double click in the menu would hit the question, or the row behind the menu.
const { justChanged, skipDoubleClick } = useDoubleClicks()
function choose(action: (wish: Wish) => unknown) {
  const wish = opened.value!
  opened.value = undefined
  justChanged()
  action(wish)
}

const menu = useTemplateRef('menu')
function askToRemove() {
  asking.value = true
  justChanged()
}
async function cancelRemoving() {
  asking.value = false
  justChanged()
  await nextTick()
  menu.value!.querySelector<HTMLElement>('.danger')!.focus()
}

/** The book leaves the list. The focus goes on in the row that takes its place, or in the last one. */
async function takeOut({ id }: Wish) {
  if (opened.value?.id === id) opened.value = undefined
  // Otherwise, the row of the open menu would move away from it.
  if (opened.value) await new Promise((resolve) => watch(opened, resolve, { once: true }))
  const index = wishes.value.findIndex((wish) => wish.id === id)
  if (index < 0) return
  const row = rowOf(wishes.value[index]!)
  const wasEdited = edited.value?.id === id
  if (wasEdited) edited.value = undefined
  wishes.value = wishes.value.filter((wish) => wish.id !== id)
  await nextTick()
  // The user may be somewhere else already.
  if (!wasEdited && document.activeElement !== document.body && !row?.contains(document.activeElement)) return
  const next = wishes.value[Math.min(index, wishes.value.length - 1)]
  const target = next && !edited.value && rowOf(next)?.querySelector<HTMLElement>(wasEdited ? '.open' : '.dots')
  ;(target || end.value)?.focus()
}

/** Why something did not work, by the id of the book. */
const errors = ref<Record<number, string | undefined>>({})
/** The ids of the books that are on their way to the shelf or being removed, and to which side their rows will go. */
const leaving = reactive(new Map<number, 'left' | 'right'>())
/** One after the other, as each new book on the shelf leaves less room for the next one. */
let queue: Promise<unknown> = Promise.resolve()
/** Hands over whether it worked. */
function send({ id }: Wish, side: 'left' | 'right', action: () => Promise<FormErrors | undefined>) {
  if (leaving.has(id)) return false
  leaving.set(id, side)
  delete errors.value[id]
  const result = queue.then(async () => {
    const found = await action()
    if (!found) return true
    leaving.delete(id)
    errors.value[id] = found.form
    return false
  })
  queue = result
  return result
}

const room = inject(roomCheck, undefined)
/** For screen readers. */
const news = ref('')
const shelve = (wish: Wish) =>
  send(wish, 'right', async () => {
    const noRoom = await room?.forNew(wish.pages)
    return (
      noRoom ??
      shelveWish(wish.id, (book) => {
        if (isClosed) return addLate?.(book)
        news.value = `“${wish.title}” is on your shelf now.`
        emit('shelved', book)
        void takeOut(wish)
      })
    )
  })
const remove = (wish: Wish) =>
  send(wish, 'left', async () => {
    const found = await deleteWish(wish.id)
    if (!found) void takeOut(wish)
    return found
  })

const giftOf = ({ id }: Wish) => wishes.value.find((wish) => wish.id === id)?.gift
const showGift = (id: number, gift?: Gift | null) =>
  (wishes.value = wishes.value.map((wish) => (wish.id === id ? { ...wish, gift } : wish)))

/** The ids of the books of a friend for which something is on its way. */
const giving = new Set<number>()
/** The user is getting the book for the friend, or takes that back. */
async function give(wish: Wish) {
  const { id, title } = wish
  if (giving.has(id)) return
  giving.add(id)
  delete errors.value[id]
  news.value = ''
  const isGetting = !giftOf(wish)
  const found = await setGift(friend!.id, id, isGetting)
  if (found) {
    errors.value[id] = found.form ?? found.shelf
    // Somebody else may have been faster, or the book is no longer there.
    await loadWishes(friend!.id, (list) => {
      const now = list.find((wish) => wish.id === id)
      if (now) return showGift(id, now.gift)
      news.value = `“${title}” is no longer on this wishlist.`
      void takeOut(wish)
    })
  } else {
    showGift(id, isGetting ? { mine: true } : null)
    news.value = isGetting ? `You’re getting “${title}”.` : `You’re no longer getting “${title}”.`
  }
  giving.delete(id)
}

const books = 'M5.5 4v13M10 4v13M14.2 4.5 18 17M3 20.5h18'
const trashCan = 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.25 11v5M13.75 11v5'
const swipes = (wish: Wish): { left: SwipeAction; right: SwipeAction } => ({
  left: { text: 'Remove', icon: trashCan, color: 'danger', leaves: true, run: () => remove(wish) },
  right: { text: 'Add to shelf', icon: books, color: 'accent', leaves: true, run: () => shelve(wish) },
})

/** Like marking a book as currently reading. Nothing happens if somebody else is getting it. */
function giftSwipes(wish: ListedWish): { left?: SwipeAction; right?: SwipeAction } {
  const run = () => give(wish)
  if (wish.gift === null) return { right: { text: 'Getting it', icon: giftIcon, color: 'accent', run } }
  if (!wish.gift?.mine) return {}
  return { left: { text: 'Not getting it', icon: `${giftIcon}M4 21.5 20 2.5`, color: 'plain', run } }
}
/** Who else is getting the book whose menu is open. */
const takenText = computed(() => {
  const gift = opened.value && giftOf(opened.value)
  return gift && !gift.mine ? giftText(gift) : undefined
})

const addedText = computed(() =>
  added && wishes.value.some(({ id }) => id === added.id) ? `“${added.title}” is on your wishlist now.` : '',
)
const emptyText = computed(() => {
  if (!loading.done || wishes.value.length > 0) return ''
  if (friend) return `${friend.username} has no books here yet.`
  return 'No books here yet. Add one with the plus button and choose “Wishlist”.'
})
</script>

<template>
  <AppOverlay
    ref="overlay"
    :title="title"
    :can-go-back="Boolean(edited)"
    @close="emit('close')"
    @back="showList"
  >
    <EditLinks
      v-if="edited"
      :id="formId"
      v-model="links"
      :wish="edited"
      :errors="saving.errors"
      @submit.prevent="saving.send"
      @removed="takeOut(edited)"
    />
    <!-- Stays in the page, so that the covers are not loaded again. -->
    <div v-show="!edited" @click.capture="skipDoubleClick">
      <p v-if="loading.errors.form || loading.errors.shelf" class="error" role="alert">
        {{ loading.errors.form ?? loading.errors.shelf }}
      </p>
      <p ref="end" role="status" tabindex="-1">{{ emptyText }}</p>
      <p class="hidden" role="status">{{ news || addedText }}</p>
      <GoogleNote v-if="wishes.some(({ googleId }) => googleId)" class="google" />
      <ul ref="list">
        <TransitionGroup name="rows">
          <WishRow
            v-for="wish in wishes"
            :key="wish.id"
            :data-id="wish.id"
            v-bind="friend ? giftSwipes(wish) : swipes(wish)"
            :class="leaving.has(wish.id) && `to-${leaving.get(wish.id)}`"
            :wish="wish"
            :is-own="!friend"
            :chosen="wish.id === opened?.id"
            :error="errors[wish.id]"
            @edit="edit(wish)"
            @menu="openMenu(wish)"
          />
        </TransitionGroup>
      </ul>
    </div>
    <template v-if="edited" #footer>
      <div class="footer">
        <p v-if="saving.errors.form" class="error" role="alert">{{ saving.errors.form }}</p>
        <AppButton type="submit" :form="formId" :disabled="saving.sending">Save links</AppButton>
      </div>
    </template>
  </AppOverlay>
  <RowMenu v-if="opened" :title="opened.title" :anchor="rowOf(opened)?.querySelector<HTMLElement>('.dots')" @close="opened = undefined">
    <div ref="menu" class="menu" @click.capture="skipDoubleClick">
      <DeleteQuestion
        v-if="asking"
        class="question"
        question="Remove this book?"
        action="Remove"
        :deleting="false"
        @delete="choose(remove)"
        @cancel="cancelRemoving"
      />
      <MenuEntry
        v-else-if="friend"
        text="I’m getting this"
        :note="takenText ?? `${friend.username} can’t see this`"
        :checked="Boolean(giftOf(opened)?.mine)"
        :disabled="Boolean(takenText)"
        @choose="choose(give)"
      >
        <path :d="giftIcon" />
      </MenuEntry>
      <template v-else>
        <MenuEntry text="Add to shelf" @choose="choose(shelve)">
          <path :d="books" />
        </MenuEntry>
        <MenuEntry text="Edit" @choose="choose(edit)">
          <path d="m4 20 1-4.5L16 4.5a2 2 0 0 1 3 0l.5.5a2 2 0 0 1 0 3L8.5 19zM14 6.5l3.5 3.5" />
        </MenuEntry>
        <MenuEntry text="Remove from wishlist" danger @choose="askToRemove">
          <path :d="trashCan" />
        </MenuEntry>
      </template>
    </div>
  </RowMenu>
</template>

<style scoped>
p {
  margin: 0;
  color: var(--color-text-muted);
  line-height: 1.4;
  outline: none;
  overflow-wrap: anywhere;
}

.error {
  color: var(--color-danger);
  font-size: 0.875rem;
}

.google {
  margin: -4px 0 14px;
}

/* As wide as in the list of all books, a little wider than the content. */
ul {
  display: grid;
  margin: 0 -8px -12px;
  padding: 0;
  grid-template-columns: minmax(0, 1fr);
  list-style: none;
}

ul:not(:has(li)) {
  display: none;
}

/* A double click on an entry would select the text of the question. */
.menu {
  user-select: none;
  -webkit-user-select: none;
}

/* In line with the entries. Next to the dots, the menu is narrow, also in a wide window. */
.menu > .question {
  flex-wrap: wrap;
  margin: 0;
  padding: 10px 14px 12px;
}

.menu > .question :deep(.text) {
  flex-basis: 100%;
  margin: 0 0 4px;
}

.footer {
  display: grid;
  padding: 14px 24px 20px;
  border-top: 1px solid var(--color-surface-hover);
  gap: 12px;
}
</style>
