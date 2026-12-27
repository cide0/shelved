<script setup lang="ts">
// The covers that a book can have: its original one and all that the user has unboxed or made.
import { computed, onMounted, reactive } from 'vue'
import { useRouter } from 'vue-router'
import type { FormErrors } from '../../../shared/accounts.ts'
import type { Book } from '../../../shared/books.ts'
import { prices } from '../../../shared/shop.ts'
import { collection, isAllUnboxed, loadCollection, nameOf } from '../covers.ts'
import { createCoverFor } from '../makingCovers.ts'
import { useLoadedPicture } from '../opening/picture.ts'
import { useSending } from '../sending.ts'
import AppOverlay from './AppOverlay.vue'
import CoinBalance from './CoinBalance.vue'
import CoverPicture from './CoverPicture.vue'
import PriceButton from './PriceButton.vue'

const { book, wear } = defineProps<{
  book: Book
  /** Puts an unboxed or own cover on the book, or the original one with null, and closes this. */
  wear: (cover: number | null) => Promise<FormErrors | undefined>
}>()
const emit = defineEmits<{ close: []; unbox: [] }>()

const { loaded: picture, loading: pictureLoading } = useLoadedPicture(() => book.coverUrl)
const current = book.cover?.id ?? null

const loading = reactive(useSending(loadCollection))
onMounted(() => loading.send())

/** The current one is next to the original one. */
const covers = computed(() => [
  { id: null, name: 'Original', on: undefined, book: { ...book, cover: undefined } },
  ...[...(collection.value ?? [])]
    .sort((a, b) => Number(b.id === current) - Number(a.id === current))
    .map((cover) => ({
      id: cover.id,
      name: nameOf(cover),
      on: cover.book && cover.book.id !== book.id ? cover.book.title : undefined,
      book: { ...book, cover },
    })),
])

// The second click of a double click on "Change cover" lands on whatever cover opens there, so it is left out below.
let chosen: number | null
const wearing = reactive(useSending(() => wear(chosen)))
function choose(id: number | null) {
  if (id === current) return emit('close')
  chosen = id
  void wearing.send()
}

const router = useRouter()
const creating = reactive(useSending(() => createCoverFor(router, book.id)))

const problem = computed(() => creating.errors.form ?? wearing.errors.form ?? loading.errors.form)
</script>

<template>
  <AppOverlay title="Change cover" @close="emit('close')">
    <template #beside-title><CoinBalance class="balance" /></template>
    <ul>
      <li v-for="cover in covers" :key="cover.id ?? 'original'">
        <button type="button" :aria-pressed="cover.id === current" @click="$event.detail > 1 || choose(cover.id)">
          <CoverPicture class="picture" :book="cover.book" :picture="picture" :loading="pictureLoading" />
          <span class="name">{{ cover.name }}</span>
          <small v-if="cover.on">On {{ cover.on }}</small>
        </button>
      </li>
    </ul>
    <template #footer>
      <div class="footer">
        <p v-if="problem" role="alert">{{ problem }}</p>
        <div class="buttons">
          <PriceButton :price="prices.cover" :disabled="isAllUnboxed" @click="emit('unbox')">Unbox a new cover</PriceButton>
          <!-- It is only paid for on the page that this opens, but nobody shall make a cover that they can't have. -->
          <PriceButton variant="outlined" :price="prices.design" :disabled="creating.sending" @click="creating.send()">
            Create a cover
          </PriceButton>
        </div>
      </div>
    </template>
  </AppOverlay>
</template>

<style scoped>
.balance {
  margin-left: auto;
}

ul {
  display: grid;
  /* For the frame around the current one. */
  padding: 3px 0 0;
  margin: 0;
  gap: 20px 16px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  list-style: none;
}

/* Those that can't be seen are not drawn yet. */
li {
  contain-intrinsic-size: auto 260px;
  content-visibility: auto;
  /* The frame around the current one reaches out of it. */
  overflow-clip-margin: 8px;
}

li button {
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

.picture {
  margin-bottom: 5px;
}

[aria-pressed='true'] .picture {
  outline: 3px solid var(--color-accent);
  outline-offset: 3px;
}

.name {
  font-weight: 600;
}

small {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  color: var(--color-text-muted);
  font-size: inherit;
  -webkit-line-clamp: 2;
  overflow-wrap: anywhere;
}

li button:focus-visible {
  outline: none;
}

li button:focus-visible .picture {
  outline: 2px solid var(--color-text);
  outline-offset: 3px;
}

.footer {
  display: grid;
  padding: 14px 24px 20px;
  border-top: 1px solid var(--color-surface-hover);
  gap: 12px;
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.buttons button {
  flex: 1 1 auto;
  padding-inline: 10px;
}

p {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}

@container (max-width: 459px) {
  ul {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .picture {
    transition: translate 0.15s;
  }

  li button:hover .picture {
    translate: 0 -3px;
  }
}
</style>
