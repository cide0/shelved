<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { Status } from '../../shared/status.ts'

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
    const response = await fetch('/api/status', { signal: AbortSignal.timeout(5000) })
    if (!response.ok) throw new Error(`Status ${response.status}`)
    const status = (await response.json()) as Status
    backend.value = 'connected'
    database.value = status.database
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
  <main>
    <img src="/shelved-favicon.svg" alt="" width="96" height="96" />
    <h1>shelved</h1>
    <ul role="status">
      <li v-for="row in rows" :key="row.name">
        <span>{{ row.name }}</span>
        {{ ' ' }}
        <span class="state" :class="row.state">{{ labels[row.state] }}</span>
      </li>
    </ul>
  </main>
</template>

<style scoped>
main {
  display: flex;
  min-height: 100vh;
  min-height: 100dvh;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px 16px;
}

h1 {
  margin: 16px 0 32px;
  font-size: 2.5rem;
  line-height: 1.1;
  letter-spacing: -0.03em;
}

ul {
  width: 100%;
  max-width: 360px;
  margin: 0;
  padding: 8px 20px;
  border-radius: 16px;
  background: var(--color-surface);
  list-style: none;
}

li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 0;
  font-weight: 600;
}

li + li {
  border-top: 1px solid var(--color-surface-raised);
}

.state {
  display: flex;
  align-items: center;
  gap: 10px;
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
</style>
