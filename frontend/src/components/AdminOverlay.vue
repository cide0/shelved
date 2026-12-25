<script setup lang="ts">
import { computed, nextTick, reactive, ref, useTemplateRef } from 'vue'
import type { User } from '../../../shared/accounts.ts'
import { useSending } from '../sending.ts'
import { loadUsers } from '../session.ts'
import AdminUser from './AdminUser.vue'
import AppOverlay from './AppOverlay.vue'
import InputField from './InputField.vue'

const emit = defineEmits<{ close: [] }>()

const users = ref<User[]>([])
const loading = reactive(useSending(() => loadUsers((list) => (users.value = list))))
void loading.send()

const search = ref('')
const wanted = computed(() => search.value.trim().toLowerCase())
const isShown = (user: User) => user.username.toLowerCase().includes(wanted.value)
const shown = computed(() => users.value.filter(isShown))

const list = useTemplateRef('list')
const note = useTemplateRef('note')

async function remove(user: User) {
  const hadFocus = list.value!.contains(document.activeElement)
  const index = shown.value.indexOf(user)
  const next = shown.value[index + 1] ?? shown.value[index - 1]
  users.value = users.value.filter((other) => other !== user)
  if (!hadFocus) return
  await nextTick()
  // The focus goes on in the row that takes its place.
  const row = next && list.value!.children[users.value.indexOf(next)]
  ;((row as HTMLElement | undefined) ?? note.value!).focus()
}
</script>

<template>
  <AppOverlay title="Admin" steady @close="emit('close')">
    <div class="search">
      <InputField
        v-model="search"
        label="Search by username"
        label-hidden
        placeholder="Search by username"
        name="search"
        autocomplete="off"
        autocapitalize="none"
        spellcheck="false"
        enterkeyhint="search"
      >
        <template #icon>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="m16 16 4.5 4.5" />
            <circle cx="11" cy="11" r="6.5" />
          </svg>
        </template>
      </InputField>
    </div>
    <p ref="note" role="status" tabindex="-1">
      {{ loading.done && shown.length === 0 ? 'No matching users.' : '' }}
    </p>
    <p v-if="loading.errors.form" class="error" role="alert">{{ loading.errors.form }}</p>
    <!-- Hidden rows stay in the page and keep their links. -->
    <ul ref="list">
      <AdminUser
        v-for="user in users"
        v-show="isShown(user)"
        :key="user.id"
        :user="user"
        @deleted="remove(user)"
      />
    </ul>
  </AppOverlay>
</template>

<style scoped>
/* Stays at the top while the list scrolls. A little wider than the content, as the question is. */
.search {
  position: sticky;
  z-index: 1;
  top: -4px;
  margin: -4px -8px 0;
  padding: 4px 8px;
  background: var(--color-surface);
}

svg {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 2;
}

ul {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  margin: 16px 0 -4px;
  padding: 0;
  gap: 16px;
  list-style: none;
}

p {
  margin: 0;
  color: var(--color-text-muted);
  outline: none;
}

p:not(:empty) {
  margin-top: 16px;
}

.error {
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}
</style>
