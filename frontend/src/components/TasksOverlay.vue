<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref } from 'vue'
import type { Tasks } from '../../../shared/tasks.ts'
import { useSending } from '../sending.ts'
import { loadTasks } from '../tasks.ts'
import AppOverlay from './AppOverlay.vue'
import TaskCard from './TaskCard.vue'

const emit = defineEmits<{ close: [] }>()

const tasks = ref<Tasks>()
/** The day that the tasks were loaded for. */
let day = ''
const loading = reactive(
  useSending(() => {
    day = new Date().toDateString()
    return loadTasks((loaded) => (tasks.value = loaded))
  }),
)
void loading.send()

// At midnight, they are open again. In the background, the browser may stop the timer.
const checkDay = () => day !== new Date().toDateString() && void loading.send()
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(checkDay, 10_000)
  document.addEventListener('visibilitychange', checkDay)
})
onUnmounted(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', checkDay)
})
</script>

<template>
  <AppOverlay title="Tasks" @close="emit('close')">
    <p v-if="loading.errors.form" class="error" role="alert">{{ loading.errors.form }}</p>
    <div v-if="tasks" class="tasks">
      <p>Set goals for yourself and earn coins for reaching them. They start again by themselves.</p>
      <TaskCard kind="pages" :task="tasks.pages" :read="tasks.pages.read" @changed="tasks = $event" />
      <TaskCard kind="books" :task="tasks.books" :read="tasks.books.read" @changed="tasks = $event" />
    </div>
  </AppOverlay>
</template>

<style scoped>
.tasks {
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);
}

p {
  margin: 0;
  color: var(--color-text-muted);
  line-height: 1.4;
}

.error {
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}
</style>
