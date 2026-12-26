<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import type { AppNotification } from '../../../shared/friends.ts'
import { loadNotifications } from '../notifications.ts'
import { useRemoving } from '../removing.ts'
import { useSending } from '../sending.ts'
import AppOverlay from './AppOverlay.vue'
import CountBadge from './CountBadge.vue'
import NotificationRow from './NotificationRow.vue'

const emit = defineEmits<{ close: [] }>()

// Loaded only once, so the "New" labels stay until the overlay is closed.
const notifications = ref<AppNotification[]>([])
const loading = reactive(useSending(() => loadNotifications((loaded) => (notifications.value = loaded))))
void loading.send()

const count = computed(() => notifications.value.filter(({ isNew }) => isNew).length)
const { list, end, remove, skipDoubleClick } = useRemoving(notifications)
</script>

<template>
  <AppOverlay title="Notifications" @close="emit('close')">
    <template #beside-title><CountBadge v-if="count" :count="count" /></template>
    <p v-if="loading.errors.form" class="error" role="alert">{{ loading.errors.form }}</p>
    <p ref="end" role="status" tabindex="-1">
      {{ loading.done && notifications.length === 0 ? 'All quiet here. Friend requests and requests for your books will show up in this list.' : '' }}
    </p>
    <ul v-if="notifications.length" ref="list" @click.capture="skipDoubleClick">
      <NotificationRow
        v-for="notification in notifications"
        :key="notification.id"
        :notification="notification"
        @answered="remove(notification)"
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
