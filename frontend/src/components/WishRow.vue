<script setup lang="ts">
// A book on a wishlist. It looks like a row in the list of all books.
import { nextTick, shallowRef, useTemplateRef } from 'vue'
import type { Suggestion } from '../../../shared/recommendations.ts'
import { gift } from '../foundWishes.ts'
import { suggestionOf } from '../recommendations.ts'
import { giftText, type ListedWish } from '../wishes.ts'
import BookCover from './BookCover.vue'
import BookLabel from './BookLabel.vue'
import DotsButton from './DotsButton.vue'
import GoogleLink from './GoogleLink.vue'
import OpenSuggestion from './OpenSuggestion.vue'
import SwipeRow, { type SwipeAction } from './SwipeRow.vue'

const { wish, isOwn } = defineProps<{
  wish: ListedWish
  /** For friends, a click takes it out like a recommended book. */
  isOwn: boolean
  /** Its menu is open. */
  chosen?: boolean
  /** What dragging it does on phones. */
  left?: SwipeAction
  right?: SwipeAction
  /** Why something with it did not work. */
  error?: string
}>()
const emit = defineEmits<{ edit: []; menu: [] }>()

const button = useTemplateRef('button')
const cover = useTemplateRef('cover')
const opened = shallowRef<{ byKeyboard: boolean; suggestion: Suggestion }>()

function click({ detail }: MouseEvent) {
  if (detail > 1) return
  if (isOwn) emit('edit')
  // Only a click with the keyboard has no detail.
  else opened.value ??= { byKeyboard: !detail, suggestion: suggestionOf(wish) }
}

async function putBack() {
  opened.value = undefined
  await nextTick()
  button.value?.focus({ preventScroll: true })
}
</script>

<template>
  <li>
    <!-- One element around everything, which gets lower when the row goes away. -->
    <div class="whole">
      <SwipeRow :left="left" :right="right">
        <div class="row" :class="{ chosen }">
          <BookCover ref="cover" class="cover" :class="{ taken: opened }" :title="wish.title" :url="wish.coverUrl" :searching="false" />
          <div class="text">
            <!-- Can be clicked anywhere in the row. The links can't be inside of it. -->
            <button
              ref="button"
              type="button"
              class="open"
              :aria-label="isOwn ? `Edit the links of “${wish.title}”` : `Look at “${wish.title}”`"
              :aria-haspopup="isOwn ? undefined : 'dialog'"
              @click="click"
            >
              <strong>{{ wish.title }}</strong>
            </button>
            <small>{{ wish.author }}</small>
            <div class="facts">
              <small v-if="wish.pages">{{ wish.pages }} {{ wish.pages === 1 ? 'page' : 'pages' }}</small>
              <GoogleLink v-if="wish.googleId" :id="wish.googleId" :title="wish.title" />
            </div>
            <div class="links">
              <a
                v-for="[shop, link] in [['Amazon', wish.amazon], ['Thalia', wish.thalia]]"
                :key="shop"
                :href="link"
                target="_blank"
                rel="noopener noreferrer"
              >
                {{ shop }}<span class="hidden">: {{ wish.title }}</span>
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path
                    d="M10 13a5 5 0 0 0 7.500.500l3-3a5 5 0 0 0-7-7l-1.700 1.700M14 11a5 5 0 0 0-7.500-.500l-3 3a5 5 0 0 0 7 7l1.700-1.700"
                  />
                </svg>
              </a>
            </div>
            <BookLabel v-if="wish.gift" class="gift" :text="giftText(wish.gift)" :icon="gift" />
          </div>
          <DotsButton
            v-if="isOwn || wish.gift !== undefined"
            :label="`More for “${wish.title}”`"
            :aria-expanded="Boolean(chosen)"
            @click="$event.detail < 2 && emit('menu')"
          />
        </div>
      </SwipeRow>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </div>
    <OpenSuggestion v-if="opened" :tile="cover!.$el" v-bind="opened" :gone="false" @close="putBack" />
  </li>
</template>

<style scoped src="./listRow.css"></style>
<style scoped>
li {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: 1fr;
}

/* As far apart as in the list of all books. */
li:not(:last-child) {
  padding-bottom: 2px;
}

.whole {
  min-height: 0;
}

.row {
  position: relative;
  padding: 8px 0 8px 8px;
  gap: 16px;
}

/* It is the book in the middle of the screen now. */
.taken {
  visibility: hidden;
}

.open {
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  cursor: pointer;
  line-height: inherit;
  text-align: left;
}

.open::after {
  position: absolute;
  border-radius: 12px;
  content: '';
  inset: 0;
}

.open:focus-visible {
  outline: none;
}

.open:focus-visible::after {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
}

.facts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  margin-top: 2px;
  column-gap: 12px;
}

.facts small {
  margin: 0;
}

/* Above the button that fills the row. */
.facts a,
.links a,
.dots {
  position: relative;
  z-index: 1;
}

/* Easy to hit without needing more room than its text. */
.facts a {
  margin-block: -13px;
}

.links {
  display: flex;
  margin-block: -4px -10px;
  column-gap: 20px;
}

.links a {
  display: inline-flex;
  min-height: 40px;
  align-items: center;
  border-radius: 4px;
  color: var(--color-accent);
  font-size: 0.875rem;
  font-weight: 600;
  gap: 6px;
  text-decoration: none;
}

@media (hover: hover) {
  .links a:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
}

.links svg {
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

/* It is lower than the dots and can go on below them. A long name still takes a second line on small phones. */
.text > .gift {
  height: auto;
  min-height: 24px;
  margin: 6px -48px 0 0;
  padding-block: 3px;
  line-height: 1.25;
  overflow-wrap: anywhere;
  white-space: normal;
}

.dots {
  margin: 0 4px 0 -12px;
}

/* The links would reach below the dots. */
@media (max-width: 350px) {
  .links svg {
    display: none;
  }
}

/* The row slides away to the side to which it can be dragged for the same, and the others close the gap. */
.rows-leave-active {
  overflow: hidden;
  pointer-events: none;
  transition:
    grid-template-rows 0.25s ease-out 0.05s,
    padding 0.25s ease-out 0.05s,
    opacity 0.25s;
}

.rows-leave-active .whole {
  transition: translate 0.25s ease-in;
}

li.rows-leave-to {
  padding: 0;
  grid-template-rows: 0fr;
  opacity: 0;
}

.rows-leave-to.to-left .whole {
  translate: -100%;
}

.rows-leave-to.to-right .whole {
  translate: 100%;
}

@media (prefers-reduced-motion: reduce) {
  .rows-leave-active,
  .rows-leave-active .whole {
    transition: none;
  }
}
</style>
