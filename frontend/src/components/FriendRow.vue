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
        <UserPicture :user="friend" :size="44" />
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
li {
  border-radius: 8px;
}

/* The question is a little higher than a row. */
li:has(.question) {
  margin-block: -12px;
}

.row {
  display: flex;
  min-height: 44px;
  align-items: center;
  gap: 14px;
}

a {
  display: flex;
  min-width: 0;
  flex: 1;
  align-items: center;
  border-radius: 22px;
  color: inherit;
  gap: 14px;
  text-decoration: none;
}

.name {
  min-width: 0;
  flex: 1;
  overflow-wrap: anywhere;
  font-weight: 600;
  line-height: 1.25;
}

/* Easy to hit, although only the small X can be seen, which ends where the fields above end. */
button {
  display: grid;
  width: 44px;
  height: 44px;
  flex: none;
  margin-right: -10px;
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

button:active,
button:focus-visible {
  color: var(--color-text);
}

button:active {
  background: var(--color-surface-hover);
}

@media (hover: hover) {
  a:hover .name {
    text-decoration: underline;
  }

  button:hover {
    background: var(--color-surface-raised);
    color: var(--color-text);
  }
}

p {
  margin: 8px 0 12px;
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}

@media (prefers-reduced-motion: reduce) {
  button {
    transition: none;
  }
}
</style>
