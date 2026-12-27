<script setup lang="ts">
// The page on which users make a cover themselves, for a book on their shelf or for none. The design stays in the browser
// until it is paid for.
import { computed, onMounted, onUnmounted, reactive, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Book } from '../../shared/books.ts'
import { coverParts, emptyDesign, maxShapes } from '../../shared/designs.ts'
import { prices, tooFewCoins, type OwnCover } from '../../shared/shop.ts'
import { startAudio } from './audio.ts'
import { loadAtGoogle, loadBooks } from './books.ts'
import { loadCoins } from './coins.ts'
import AppButton from './components/AppButton.vue'
import CoinBalance from './components/CoinBalance.vue'
import CoverPanel from './components/CoverPanel.vue'
import FlatCover from './components/FlatCover.vue'
import HomeLink from './components/HomeLink.vue'
import IconButton from './components/IconButton.vue'
import MakingOverlay from './components/MakingOverlay.vue'
import NewOwnCoverOverlay from './components/NewOwnCoverOverlay.vue'
import PriceButton from './components/PriceButton.vue'
import { loadDesigns, makeCover, spineOf, wearCover } from './covers.ts'
import { partNames, useDesigning, type CoveredBook } from './designs/designing.ts'
import { forgetDraft, loadDraft, saveDraft } from './designs/draft.ts'
import { isCalm } from './device.ts'
import { waitingBook } from './makingCovers.ts'
import { useSending } from './sending.ts'
import { user } from './session.ts'

const route = useRoute()
const router = useRouter()

/** The design belongs to this user, also while they log out. */
const owner = user.value!.id

/** The book on the shelf, from the address, so that it is still known after the page was reloaded. */
const bookId = /^\d{1,10}$/.test(String(route.query.book)) ? Number(route.query.book) : undefined
/** The middle of all heights that the backend gives to new books. */
const usualHeight = 131

const found = shallowRef<Book>()
const summary = shallowRef<CoveredBook['summary']>()
const problem = ref<string>()

const named = computed(() => ({ title: found.value?.title ?? '', author: found.value?.author ?? '' }))
const book = computed<CoveredBook>(() => ({
  // Without a book, this shows where they will be.
  title: named.value.title || 'Title',
  author: named.value.author || 'Author',
  spine: spineOf(found.value ?? { pages: null, height: usualHeight }),
  summary: summary.value,
}))

async function loadBook(id: number) {
  const errors = await loadBooks(({ books }) => {
    found.value = books.find((book) => book.id === id && !book.returnedFrom && book.loan?.kind !== 'borrowed')
  })
  if (!found.value) {
    problem.value = errors
      ? 'Your book can’t be loaded. You can still make the cover, and put it on the book later.'
      : 'This book is no longer on your shelf. You can still make the cover, and use it for another one.'
    return
  }
  await loadAtGoogle(id, ({ summary: pieces, summaryId }) => {
    if (pieces && summaryId) summary.value = { text: pieces.map(({ text }) => text).join(''), googleId: summaryId }
  })
}
if (bookId !== undefined) void loadBook(bookId)
/** Nothing jumps as soon as the book is there. */
const isReady = computed(() => bookId === undefined || Boolean(found.value || problem.value))

const designing = reactive(useDesigning(loadDraft(owner) ?? emptyDesign(), () => book.value))
const made = shallowRef<OwnCover>()
watch(
  () => designing.design,
  (design) => made.value || saveDraft(owner, design),
  { deep: true },
)

const refresh = () => void loadCoins()
onMounted(() => {
  refresh()
  window.addEventListener('focus', refresh)
})
let isGone = false
onUnmounted(() => {
  isGone = true
  window.removeEventListener('focus', refresh)
})

const flat = useTemplateRef('flat')
/** On phones, the cover is at the top, above everything else. */
function showCover() {
  flat.value?.focus()
  window.scrollTo?.({ top: 0, behavior: isCalm() ? 'auto' : 'smooth' })
}

function goBack() {
  if (isGone) return
  if (bookId !== undefined) waitingBook.value = bookId
  // The page does not stay in the history, as there is nothing left to do on it.
  void router.replace('/')
}
/** Everybody who goes to the start of their shelf wants to see the shelf. */
const goHome = () => void (waitingBook.value = undefined)

/** The animation of making the cover. Null when it can't be shown, and then the new cover is in a small window. */
const animation = shallowRef<typeof import('./making/making.ts') | null>()
/** It is large, so it is only loaded when a cover is made. The cover is already paid for, so nobody waits for long. */
async function loadAnimation() {
  const waiting = new Promise<null>((resolve) => setTimeout(() => resolve(null), 10_000))
  return Promise.race([import('./making/making.ts').catch(() => null), waiting])
}

const making = reactive(
  useSending(async () => {
    // Phones only allow sounds that start with a click.
    startAudio()
    const loading = loadAnimation()
    designing.end()
    // The cover could not be shown otherwise.
    if (!(await loadDesigns())) return { form: 'The page can’t be loaded. Reload it to try again.' }
    const errors = await makeCover(designing.design, (cover) => {
      made.value = cover
      forgetDraft(owner)
    })
    if (!errors) animation.value = await loading
    if (!errors?.form || errors.form === tooFewCoins) return errors
    return { form: `${errors.form} If your coins are gone, the new cover is already among your covers.` }
  }),
)

/** Without a book, the cover just stays in the collection. */
const use = computed(() => {
  const cover = made.value
  if (!cover) return
  if (found.value) {
    const { id } = found.value
    return async () => (await wearCover(id, cover.id, () => {})) ?? void goBack()
  }
})
</script>

<template>
  <div class="page">
    <header>
      <HomeLink @click="goHome" />
      <span class="balance"><span class="hidden">You have </span><CoinBalance /></span>
    </header>
    <!-- Nothing changes any more while the cover is being paid for. -->
    <main :inert="making.sending">
      <section class="stage" aria-label="Your cover">
        <div class="head">
          <IconButton class="back" label="Back without making a cover" title="Back" @click="goBack">
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>
          </IconButton>
          <h1>Create a cover</h1>
          <IconButton class="undo" label="Undo" title="Undo" :disabled="!designing.canUndo" @click="designing.undo">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 4 4 9l5 5M4 9h10a6 6 0 0 1 0 12" /></svg>
          </IconButton>
          <IconButton class="redo" label="Redo" title="Redo" :disabled="!designing.canRedo" @click="designing.redo">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="m15 4 5 5-5 5m5-5H10a6 6 0 0 0 0 12" /></svg>
          </IconButton>
          <AppButton class="empty" variant="raised" title="Start empty" @click="designing.clear">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></svg>
            <span>Start empty</span>
          </AppButton>
        </div>
        <div class="tabs" role="group" aria-label="Part of the cover">
          <button
            v-for="part in coverParts"
            :key="part"
            type="button"
            :aria-pressed="part === designing.part"
            @click="part !== designing.part && designing.show(part)"
          >
            {{ partNames[part] }} <small>{{ designing.design[part].items.length }}/{{ maxShapes }}</small>
          </button>
        </div>
        <FlatCover ref="flat" class="flat" :class="{ waiting: !isReady }" :designing="designing" :book="book" />
        <p v-if="problem" class="problem" role="status">{{ problem }}</p>
      </section>
      <section class="panel" aria-label="Colors and shapes">
        <CoverPanel :designing="designing" @picked="showCover" />
      </section>
      <div class="make">
        <p v-if="making.errors.form" class="error" role="alert">{{ making.errors.form }}</p>
        <PriceButton class="buy" :price="prices.design" :disabled="making.sending || Boolean(made)" @click="making.send()">
          Make this cover
        </PriceButton>
      </div>
    </main>
    <template v-if="made && animation !== undefined">
      <MakingOverlay
        v-if="animation"
        :make="animation.makeBook"
        :design="designing.design"
        :book="book"
        :use="use"
        @later="goBack"
        @failed="animation = null"
      />
      <NewOwnCoverOverlay v-else :cover="made" v-bind="named" :use="use" @later="goBack" />
    </template>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  height: 100dvh;
  min-height: 240px;
  flex-direction: column;
}

header {
  display: flex;
  flex: none;
  align-items: center;
  padding: 12px 24px;
}

/* Looks like the button for the shop, which is not here. */
.balance {
  display: flex;
  min-height: 48px;
  align-items: center;
  padding: 0 16px 0 11px;
  background: var(--color-surface-raised);
  border-radius: 24px;
}

.balance:not(:has(svg)) {
  visibility: hidden;
}

main {
  display: grid;
  min-height: 0;
  flex: 1;
  padding: 0 8px 8px;
  gap: 8px;
  grid-template: minmax(0, 1fr) auto / minmax(0, 1fr) 392px;
}

main > * {
  min-width: 0;
  background: var(--color-surface);
  border-radius: 12px;
}

.stage {
  display: flex;
  min-height: 0;
  flex-direction: column;
  padding: 20px 24px 14px;
  grid-row: 1 / 3;
}

.head {
  display: flex;
  align-items: center;
  gap: 8px;
}

h1 {
  margin: 0 auto 0 6px;
  font-size: 1.75rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.1;
}

.head button {
  height: 44px;
  min-height: 44px;
}

.back,
.undo,
.redo {
  width: 44px;
}

.head path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.undo path,
.redo path {
  translate: 0 -0.5px;
}

.undo:disabled,
.redo:disabled {
  opacity: 0.4;
  pointer-events: none;
}

.empty {
  padding-inline: 18px;
  white-space: nowrap;
}

.empty svg {
  display: none;
}

.tabs {
  display: flex;
  align-self: center;
  margin-top: 12px;
  padding: 4px;
  background: var(--color-surface-raised);
  border-radius: 26px;
  gap: 4px;
}

.tabs button {
  min-height: 44px;
  padding: 0 18px;
  border: 0;
  background: none;
  border-radius: 22px;
  color: var(--color-text-muted);
  cursor: pointer;
  font-weight: 700;
  white-space: nowrap;
}

.tabs small {
  margin-left: 2px;
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  opacity: 0.8;
}

.tabs [aria-pressed='true'] {
  background: var(--color-text);
  color: var(--color-background);
}

@media (hover: hover) {
  .tabs button:hover:not([aria-pressed='true']) {
    color: var(--color-text);
  }
}

.flat {
  flex: 1;
}

.waiting {
  visibility: hidden;
}

.problem,
.error {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.3;
  text-align: center;
}

.problem {
  color: var(--color-text-muted);
}

.error {
  margin-bottom: 10px;
  color: var(--color-danger);
}

.panel {
  overflow-y: auto;
  padding: 20px;
  scrollbar-color: var(--color-border) transparent;
  scrollbar-width: thin;
}

.make {
  padding: 12px;
}

.buy {
  width: 100%;
  min-height: 52px;
  border-radius: 26px;
  font-size: 1.0625rem;
  font-weight: 800;
}

/* Upright phones: one part of the cover stays at the top, and the button at the bottom, while the rest scrolls. */
@media (max-width: 860px) and (min-height: 501px) {
  .page {
    height: auto;
    min-height: 100dvh;
  }

  header {
    padding: 8px 16px;
  }

  main {
    display: flex;
    flex-direction: column;
    padding: 0;
  }

  .stage {
    position: sticky;
    z-index: 3;
    top: 0;
    padding: 12px 12px 10px;
    border-radius: 0 0 16px 16px;
    box-shadow: 0 10px 20px color-mix(in srgb, var(--color-background) 70%, transparent);
  }

  h1 {
    font-size: 1.375rem;
  }

  .tabs {
    align-self: stretch;
    margin-top: 8px;
  }

  .tabs button {
    flex: 1;
    padding: 0 6px;
  }

  .flat {
    height: min(36svh, 340px);
    flex: none;
  }

  .panel {
    flex: 1;
    margin: 0 8px;
    overflow: visible;
    padding: 16px 16px 24px;
    border-radius: 12px 12px 0 0;
  }

  /* With the keyboard, nothing is behind the cover or the button at the bottom. */
  .panel :deep(:is(button, input, [tabindex])) {
    scroll-margin: calc(min(36svh, 340px) + 150px) 0 96px;
  }

  .make {
    position: sticky;
    z-index: 4;
    bottom: 0;
    padding: 10px 16px max(10px, env(safe-area-inset-bottom));
    border-radius: 16px 16px 0 0;
    box-shadow: 0 -8px 20px color-mix(in srgb, var(--color-background) 70%, transparent);
  }
}

@media (max-width: 429px) {
  h1 {
    font-size: 1.125rem;
  }
}

@media (max-width: 379px) {
  .head {
    gap: 6px;
  }

  h1 {
    margin-left: 2px;
  }
}

@media (max-width: 349px) {
  .head {
    gap: 3px;
  }

  h1 {
    font-size: 1rem;
  }
}

/* Low windows and phones that are held sideways: the panel stays next to the cover. */
@media (max-height: 500px) {
  header {
    padding: 4px 16px;
  }

  main {
    grid-template-columns: minmax(0, 1fr) clamp(236px, 40%, 392px);
  }

  .stage {
    display: grid;
    padding: 8px 12px;
    gap: 4px 8px;
    grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr) auto;
  }

  .stage > .flat,
  .stage > .problem {
    height: 100%;
    grid-column: 1 / 3;
  }

  h1 {
    position: absolute;
    overflow: hidden;
    width: 1px;
    height: 1px;
    clip-path: inset(50%);
  }

  .undo {
    margin-left: auto;
  }

  .tabs {
    margin: 0;
    padding: 0;
  }

  .tabs button {
    padding: 0 12px;
  }

  .panel {
    padding: 12px 16px;
  }

  .make {
    padding: 8px;
  }

  .buy {
    min-height: 44px;
    padding-inline: 12px;
  }
}

/* The smallest ones have no room for the number of shapes, which is in the panel too. */
@media (max-height: 500px) and (max-width: 860px) {
  .head {
    gap: 2px;
  }

  .tabs button {
    padding: 0 9px;
    font-size: 0.875rem;
  }

  .tabs small {
    display: none;
  }
}

/* Here, the parts of the cover don't fit next to the other buttons. */
@media (max-height: 500px) and (max-width: 660px) {
  .stage {
    grid-template: auto auto minmax(0, 1fr) auto / minmax(0, 1fr);
  }

  .stage > .flat,
  .stage > .problem {
    grid-column: 1;
  }

  .tabs button {
    flex: 1;
  }

  .tabs {
    align-self: stretch;
  }
}

/* Next to all the other buttons, there is only room for an icon. */
@media (max-width: 479px), (max-height: 500px) and (max-width: 860px) {
  .empty {
    display: grid;
    width: 44px;
    flex: none;
    padding: 0;
    place-items: center;
  }

  .empty svg {
    display: block;
  }

  .empty span {
    position: absolute;
    overflow: hidden;
    width: 1px;
    height: 1px;
    clip-path: inset(50%);
  }
}
</style>
