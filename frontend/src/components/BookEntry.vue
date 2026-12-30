<script setup lang="ts">
// A quote or a note on a page.
import { computed, shallowRef } from 'vue'
import type { Entry, EntryKind, Quote } from '../../../shared/entries.ts'
import { isCalm } from '../device.ts'
import { useDoubleTap } from '../opening/doubleTap.ts'
import type { Rights } from '../opening/pages.ts'
import { user } from '../session.ts'
import UserPicture from './UserPicture.vue'

const { kind, entry, rights = 'all' } = defineProps<{
  kind: EntryKind
  entry: Entry
  /** Of the text, up to 1. */
  size: number
  rights?: Rights
}>()
const emit = defineEmits<{ edit: []; remove: []; like: [quote: Quote]; likers: [quote: Quote] }>()

const quote = computed(() => (kind === 'quote' ? (entry as Quote) : undefined))
const writer = computed(() => quote.value?.writer)
/** The owner of the book can delete the quotes of others, but not change them. */
const isOwn = computed(() => kind === 'note' || writer.value?.id === user.value?.id)
const mayDelete = computed(() => rights === 'all' || (rights === 'own' && isOwn.value))
const likes = computed(() => quote.value?.likes.length ?? 0)
const isLiked = computed(() => quote.value?.likes.some(({ id }) => id === user.value?.id))

const heart = 'M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z'
/** The big heart that pops up where the quote was tapped. */
const popped = shallowRef<{ x: number; y: number; time: number }>()

/** Two quick taps do the same as the heart below the quote, but never take a like back. */
const listeners = useDoubleTap(({ currentTarget, clientX, clientY, timeStamp }) => {
  if (!quote.value || isOwn.value) return
  if (!isLiked.value) emit('like', quote.value)
  if (isCalm()) return
  const { left, top } = (currentTarget as Element).getBoundingClientRect()
  popped.value = { x: clientX - left, y: clientY - top, time: timeStamp }
})
</script>

<template>
  <div class="entry" :style="{ '--size': size }" :data-entry="`${kind}-${entry.id}`" v-on="listeners">
    <p>{{ kind === 'quote' ? `“${entry.text}”` : entry.text }}</p>
    <div class="about">
      <UserPicture v-if="writer" class="picture" :user="writer" :size="26" />
      <span class="from"><template v-if="writer"><b>{{ writer.username }}</b> · page {{ entry.page }}</template><template v-else>Page {{ entry.page }}</template></span>
      <button v-if="isOwn && rights !== 'none'" type="button" :aria-label="`Edit this ${kind}`" @click="emit('edit')">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m4 20 1-4L16.500 4.500l3 3L8 19z" /></svg>
      </button>
      <button v-if="mayDelete" type="button" :aria-label="`Delete this ${kind}`" @click="emit('remove')">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" /></svg>
      </button>
      <div v-if="quote" class="likes">
        <!-- Nobody can like their own quotes, so there the heart only explains the number. -->
        <component
          :is="isOwn ? 'span' : 'button'"
          class="heart"
          v-bind="isOwn ? { role: 'img' } : { type: 'button', 'aria-pressed': isLiked }"
          :aria-label="isOwn ? 'Likes on your quote' : 'Like this quote'"
          @click="!isOwn && emit('like', quote)"
        >
          <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
            <path :d="heart" />
          </svg>
        </component>
        <button type="button" class="number" :aria-label="`${likes} like${likes === 1 ? '' : 's'}, show who`" @click="emit('likers', quote)">{{ likes }}</button>
      </div>
    </div>
    <!-- With the key, it starts anew for every two taps. -->
    <svg
      v-if="popped"
      :key="popped.time"
      class="popped"
      :style="{ '--x': `${popped.x}px`, '--y': `${popped.y}px` }"
      viewBox="0 0 24 24"
      aria-hidden="true"
      @animationend="popped = undefined"
    >
      <path :d="heart" />
    </svg>
  </div>
</template>

<style scoped>
.entry {
  position: relative;
  padding: 14px 0 6px;
  border-top: 1px solid var(--color-paper-line);
}

p {
  margin: 0;
  font-size: calc(1.0625rem * var(--size));
  line-height: 1.42;
  overflow-wrap: anywhere;
  white-space: pre-line;
}

.about {
  display: flex;
  min-height: 44px;
  align-items: center;
  color: var(--color-ink-muted);
  font-size: 0.875rem;
  gap: 8px;
  line-height: 1.4;
}

.picture {
  background: var(--color-ink);
  color: var(--color-paper);
}

.from {
  min-width: 0;
  flex: 1;
  overflow-wrap: anywhere;
}

b {
  color: var(--color-ink);
  font-weight: 600;
}

.likes {
  display: flex;
  flex: none;
}

button,
.heart {
  display: grid;
  width: 36px;
  height: 44px;
  flex: none;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--color-ink-muted);
  place-items: center;
}

button {
  cursor: pointer;
}

.heart[aria-pressed='true'] {
  color: var(--color-ink-accent);
}

.heart[aria-pressed='true'] path {
  fill: currentColor;
}

.number {
  width: auto;
  min-width: 28px;
  padding: 0 6px 0 2px;
  color: var(--color-ink);
  font-weight: 700;
  place-items: center start;
}

/* The page cuts off everything outside of it. */
button:focus-visible {
  outline-offset: -2px;
}

@media (hover: hover) {
  button:not([aria-pressed='true']):hover {
    color: var(--color-ink);
  }
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

/* It stays inside of the quote at its biggest, as the page would cut it off or start to scroll otherwise. */
.popped {
  --half: 34px;

  position: absolute;
  top: clamp(var(--half), var(--y), 100% - var(--half));
  left: clamp(var(--half), var(--x), 100% - var(--half));
  width: 60px;
  height: 60px;
  margin: -30px;
  animation: pop 0.8s both;
  color: var(--color-ink-accent);
  pointer-events: none;
}

/* With an outline of paper around it, the letters below it don't mix with it. */
.popped path {
  fill: currentColor;
  paint-order: stroke;
  stroke: var(--color-paper);
  stroke-width: 2.5;
}

@keyframes pop {
  0% {
    animation-timing-function: ease-out;
    opacity: 0;
    transform: scale(0.3);
  }

  22% {
    animation-timing-function: ease-in-out;
    opacity: 1;
    transform: scale(1.12);
  }

  38%,
  65% {
    animation-timing-function: ease-in;
    opacity: 1;
    transform: none;
  }

  100% {
    opacity: 0;
    transform: scale(0.85);
  }
}
</style>
