<script setup lang="ts">
// A friend in the list, or the question before removing them.
import { nextTick, reactive, ref, useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'
import type { Person } from '../../../shared/friends.ts'
import { removeFriend } from '../friends.ts'
import { useSending } from '../sending.ts'
import DeleteQuestion from './DeleteQuestion.vue'
import UserPicture from './UserPicture.vue'

const { friend } = defineProps<{ friend: Person }>()
const emit = defineEmits<{ removed: []; visit: [] }>()

const asking = ref(false)
const removeButton = useTemplateRef('removeButton')
const removing = reactive(useSending(() => removeFriend(friend.id)))

/** With one of these keys, the browser opens the shelf in another tab or window. */
const visit = (event: MouseEvent) =>
  event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || emit('visit')

async function remove() {
  await removing.send()
  if (removing.done) emit('removed')
}

async function cancel() {
  asking.value = false
  removing.errors = {}
  await nextTick()
  removeButton.value!.focus()
}
</script>

<template>
  <li tabindex="-1">
    <template v-if="asking">
      <DeleteQuestion
        :question="`Remove ${friend.username}?`"
        action="Remove"
        :deleting="removing.sending"
        @delete="remove"
        @cancel="cancel"
      />
      <p v-if="removing.errors.form" role="alert">{{ removing.errors.form }}</p>
    </template>
    <div v-else class="row">
      <RouterLink :to="`/shelf/${friend.id}`" draggable="false" @click="visit">
        <UserPicture class="picture" :user="friend" :size="44" />
        <span class="name">{{ friend.username }}</span>
      </RouterLink>
      <button ref="removeButton" type="button" :aria-label="`Remove ${friend.username}`" @click="asking = true">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="m7.5 7.5 9 9M16.5 7.500l-9 9" fill="none" stroke="currentColor" stroke-width="1.6" />
        </svg>
      </button>
    </div>
  </li>
</template>

<style scoped>
/* A card like in the shop. All of it is the link, except for the X. */
li {
  position: relative;
  padding: 10px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  transition: background-color 0.15s;
}

li:has(a:active) {
  background: var(--color-surface-hover);
}

.row {
  display: flex;
  min-height: 44px;
  align-items: center;
  gap: 8px;
}

a {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  color: inherit;
  gap: 14px;
  text-decoration: none;
}

/* Stretches the link over the whole card. */
a::after {
  position: absolute;
  inset: 0;
  border-radius: 12px;
  content: '';
}

a:focus-visible {
  outline: none;
}

a:focus-visible::after {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

/* Can be seen on the card, also while the mouse is over it. */
a > .picture {
  background: var(--color-surface);
}

.name {
  min-width: 0;
  flex: 1;
  overflow-wrap: anywhere;
  font-weight: 600;
  line-height: 1.25;
}

/* On top of the link, and easy to hit, although only the small X can be seen. */
.row > button {
  position: relative;
  display: grid;
  width: 44px;
  height: 44px;
  flex: none;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
  color: var(--color-text-muted);
  cursor: pointer;
  place-items: center;
  transition:
    background-color 0.15s,
    color 0.15s;
}

.row > button:active,
.row > button:focus-visible {
  color: var(--color-text);
}

.row > button:active {
  background: var(--color-surface-hover);
}

@media (hover: hover) {
  li:has(a:hover) {
    background: var(--color-surface-hover);
  }

  .row > button:hover {
    background: var(--color-surface-hover);
    color: var(--color-text);
  }
}

/* The card is already around the question, which is as high as the row if there is enough room. */
li > .question {
  margin: 0;
  padding: 0 0 0 6px;
}

/* Next to the buttons, also on phones, unless a word of it is too long for that. */
li > .question :deep(.text) {
  width: min-content;
  flex: 1 1 auto;
  margin: 0;
  overflow-wrap: break-word;
}

li > .question :deep(button) {
  padding-inline: 14px;
}

p {
  margin: 8px 6px 2px;
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}

@media (prefers-reduced-motion: reduce) {
  li,
  .row > button {
    transition: none;
  }
}
</style>
