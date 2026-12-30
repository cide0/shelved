<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue'
import type { AppNotification, Person } from '../../../shared/friends.ts'
import { loadNewer, loadNotifications, useLoadingAgain } from '../notifications.ts'
import { useRemoving } from '../removing.ts'
import { useSending } from '../sending.ts'
import AppOverlay from './AppOverlay.vue'
import BesideTitle from './BesideTitle.vue'
import CountBadge from './CountBadge.vue'
import NotificationRow from './NotificationRow.vue'

const emit = defineEmits<{
  close: []
  /** A quote off should be opened. */
  round: [round: { id: number; friend: Person | null }]
}>()

// The "New" labels stay until the overlay is closed, although everything here counts as seen.
const notifications = ref<AppNotification[]>([])
const loading = reactive(useSending(() => loadNotifications((loaded) => (notifications.value = loaded))))
const opened = loading.send()

const count = computed(() => notifications.value.filter(({ isNew }) => isNew).length)
const { list, end, remove, justChanged, skipDoubleClick } = useRemoving(notifications)

useLoadingAgain(async () => {
  await opened
  await loadNewer(update)
})

/** What is new comes in at the top, and requests that are gone disappear. What the user looks at stays where it is. */
async function update(loaded: AppNotification[]) {
  loading.errors = {}
  loading.done = true
  const known = new Map(notifications.value.map((notification) => [notification.id, notification]))
  const isSame = loaded.length === known.size && loaded.every(({ id }) => known.has(id))
  if (isSame) return
  const rows = [...(list.value?.children ?? [])]
  const focused = notifications.value[rows.findIndex((row) => row.contains(document.activeElement))]
  const isLeft = ({ id }: AppNotification) => loaded.some((other) => other.id === id)
  const kept = rows.filter((_row, index) => isLeft(notifications.value[index]!)) as HTMLElement[]
  const scroller = list.value?.closest<HTMLElement>('.content')
  const first = kept.find((row) => row.getBoundingClientRect().bottom > scroller!.getBoundingClientRect().top)
  const before = first?.getBoundingClientRect().top ?? 0
  if (focused && !isLeft(focused)) void remove(focused)
  // The user may be about to click on what was there until now.
  justChanged()
  notifications.value = loaded.map((notification) => known.get(notification.id) ?? notification)
  await nextTick()
  // At the very top, what is new can be seen.
  if (first && scroller?.scrollTop) scroller.scrollTop += first.getBoundingClientRect().top - before
}
</script>

<template>
  <AppOverlay title="Notifications" @close="emit('close')">
    <template #beside-title><BesideTitle v-if="count"><CountBadge :count="count" /></BesideTitle></template>
    <p v-if="loading.errors.form" class="error" role="alert">{{ loading.errors.form }}</p>
    <p ref="end" role="status" tabindex="-1">
      {{ loading.done && notifications.length === 0 ? 'All quiet here. Friend requests, requests for your books and quote offs will show up in this list.' : '' }}
    </p>
    <ul v-if="notifications.length" ref="list" @click.capture="skipDoubleClick">
      <NotificationRow
        v-for="notification in notifications"
        :key="notification.id"
        :notification="notification"
        @answered="remove(notification)"
        @round="emit('round', { id: $event, friend: notification.person })"
      />
    </ul>
  </AppOverlay>
</template>

<style scoped>
/* The lines between the rows are a little wider than the content. */
ul {
  margin: -4px -8px -8px;
  padding: 0;
  list-style: none;
  /* The place in the list is kept by `update`, as not all browsers do that. */
  overflow-anchor: none;
}

p {
  margin: 0;
  color: var(--color-text-muted);
  line-height: 1.4;
  outline: none;
}

.error {
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}
</style>
