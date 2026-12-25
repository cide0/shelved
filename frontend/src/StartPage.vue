<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { Status } from '../../shared/status.ts'
import AppButton from './components/AppButton.vue'
import { api, logOut } from './session.ts'
import Showcase from './Showcase.vue'

type State = 'checking' | 'connected' | 'disconnected' | 'unknown'

const labels: Record<State, string> = {
  checking: 'Checking…',
  connected: 'Connected',
  disconnected: 'Not connected',
  unknown: 'Unknown',
}

const backend = ref<State>('checking')
const database = ref<State>('checking')
const rows = computed(() => [
  { name: 'Backend', state: backend.value },
  { name: 'Database', state: database.value },
])

let timer: ReturnType<typeof setTimeout> | undefined
let left = false

async function check() {
  try {
    const response = await api('/status')
    // Without the database, the backend cannot even check the login and answers with 503.
    if (!response.ok && response.status !== 503) throw new Error(`Status ${response.status}`)
    const status = (await response.json()) as Partial<Status>
    backend.value = 'connected'
    database.value = status.database ?? 'disconnected'
  } catch {
    // Without the backend, nothing is known about the database.
    backend.value = 'disconnected'
    database.value = 'unknown'
  }
  if (!left) timer = setTimeout(check, 3000)
}

onMounted(check)
onUnmounted(() => {
  left = true
  clearTimeout(timer)
})
</script>

<template>
  <header>
    <h1><img src="/shelved-logo.svg" alt="shelved" width="137" height="30" /></h1>
    <ul role="status">
      <li v-for="row in rows" :key="row.name">
        <span>{{ row.name }}</span>
        {{ ' ' }}
        <span class="state" :class="row.state">{{ labels[row.state] }}</span>
      </li>
    </ul>
    <AppButton variant="outlined" @click="logOut">Log out</AppButton>
  </header>
  <main>
    <Showcase />
  </main>
</template>

<style scoped>
header,
main {
  max-width: 1440px;
  margin: 0 auto;
  padding: 24px 40px;
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding-bottom: 0;
}

main {
  padding-bottom: 40px;
}

h1 {
  margin: 0;
  line-height: 0;
}

ul {
  display: flex;
  margin: 0 0 0 auto;
  padding: 0 24px;
  border-radius: 24px;
  background: var(--color-surface);
  gap: 32px;
  list-style: none;
}

li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  font-weight: 600;
}

.state {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--color-text-muted);
  font-weight: 400;
}

.state::before {
  width: 10px;
  height: 10px;
  border: 2px solid currentColor;
  border-radius: 50%;
  content: '';
}

.connected {
  color: var(--color-accent);
}

.connected::before {
  background: currentColor;
}

.disconnected {
  color: var(--color-danger);
}

@media (max-width: 700px) {
  header {
    flex-direction: column;
    align-items: stretch;
    gap: 20px;
  }

  header,
  main {
    padding: 16px 16px 0;
  }

  main {
    padding-bottom: 16px;
  }

  ul {
    display: block;
    margin: 0;
    border-radius: 12px;
  }

  li + li {
    border-top: 1px solid var(--color-surface-raised);
  }
}
</style>
