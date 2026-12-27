<script setup lang="ts">
import { computed, inject, nextTick, onUnmounted, reactive, ref, shallowRef, useId, useTemplateRef } from 'vue'
import type { Book } from '../../../shared/books.ts'
import type { Person } from '../../../shared/friends.ts'
import type { LinksForm, Wish } from '../../../shared/wishes.ts'
import { roomCheck } from '../room.ts'
import { useSending } from '../sending.ts'
import { loadWishes, saveLinks, shelveWish } from '../wishes.ts'
import AppButton from './AppButton.vue'
import AppOverlay from './AppOverlay.vue'
import EditLinks from './EditLinks.vue'
import GoogleNote from './GoogleNote.vue'
import WishRow from './WishRow.vue'

const { friend, addLate } = defineProps<{
  /** Whose wishlist it is. Without a friend, it is the user's own one. */
  friend?: Person
  /** The book that the user has just added. */
  added?: Wish
  /** Takes a book that only arrives after the window was closed, when it can't tell anything any more. */
  addLate?: (book: Book) => void
}>()
const emit = defineEmits<{ close: []; shelved: [book: Book] }>()

let isClosed = false
onUnmounted(() => (isClosed = true))

/** The newest one is at the top. */
const wishes = shallowRef<Wish[]>([])
const loading = reactive(useSending(() => loadWishes(friend?.id, (list) => (wishes.value = list))))
void loading.send()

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
      wishes.value = wishes.value.map((wish) => (wish === edited.value ? saved : wish))
      void showList(wishes.value.indexOf(saved))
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

/** The focus goes on in the row at this place, or in the last one. */
async function showList(index: number) {
  edited.value = undefined
  await nextTick()
  const row = list.value?.children[Math.min(index, wishes.value.length - 1)]
  ;(row?.querySelector('button') ?? end.value)?.focus()
}

function showWithout(wish: Wish) {
  const index = wishes.value.indexOf(wish)
  wishes.value = wishes.value.filter((other) => other !== wish)
  void showList(index)
}

/** The last book that the user wanted to put on the shelf. */
const shelved = shallowRef<Wish>()
const room = inject(roomCheck, undefined)
const shelving = reactive(
  useSending(async () => {
    const { id, pages } = shelved.value!
    const noRoom = await room?.forNew(pages)
    return noRoom ?? shelveWish(id, (book) => (isClosed ? addLate?.(book) : emit('shelved', book)))
  }),
)
function shelve(wish: Wish) {
  // One after the other, as the overlay closes after the first one.
  if (shelving.sending) return
  shelved.value = wish
  void shelving.send()
}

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
    @back="showList(wishes.indexOf(edited!))"
  >
    <EditLinks
      v-if="edited"
      :id="formId"
      v-model="links"
      :wish="edited"
      :errors="saving.errors"
      @submit.prevent="saving.send"
      @removed="showWithout(edited)"
    />
    <!-- Stays in the page, so that the covers are not loaded again. -->
    <div v-show="!edited">
      <p v-if="loading.errors.form || loading.errors.shelf" class="error" role="alert">
        {{ loading.errors.form ?? loading.errors.shelf }}
      </p>
      <p ref="end" role="status" tabindex="-1">{{ emptyText }}</p>
      <p class="hidden" role="status">{{ added && wishes.some(({ id }) => id === added!.id) ? `“${added.title}” is on your wishlist now.` : '' }}</p>
      <GoogleNote v-if="wishes.some(({ googleId }) => googleId)" class="google" />
      <ul v-if="wishes.length" ref="list">
        <WishRow
          v-for="wish in wishes"
          :key="wish.id"
          :wish="wish"
          :is-own="!friend"
          :error="wish.id === shelved?.id ? shelving.errors.form : undefined"
          @edit="edit(wish)"
          @shelve="shelve(wish)"
        />
      </ul>
    </div>
    <template v-if="edited" #footer>
      <div class="footer">
        <p v-if="saving.errors.form" class="error" role="alert">{{ saving.errors.form }}</p>
        <AppButton type="submit" :form="formId" :disabled="saving.sending">Save links</AppButton>
      </div>
    </template>
  </AppOverlay>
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

ul {
  display: grid;
  margin: 0;
  padding: 0;
  gap: 18px;
  grid-template-columns: minmax(0, 1fr);
  list-style: none;
}

.footer {
  display: grid;
  padding: 14px 24px 20px;
  border-top: 1px solid var(--color-surface-hover);
  gap: 12px;
}
</style>
