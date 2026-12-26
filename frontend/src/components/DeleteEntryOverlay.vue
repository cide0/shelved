<script setup lang="ts">
// Asks before a quote or a note is gone.
import { reactive } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import type { EntryKind } from '../../../shared/entries.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'
import AppOverlay from './AppOverlay.vue'

const { remove } = defineProps<{
  kind: EntryKind
  /** Returns what is wrong. Otherwise it closes the window. */
  remove: () => Promise<FormErrors | undefined>
}>()
const emit = defineEmits<{ close: [] }>()

const deleting = reactive(useSending(() => remove()))
</script>

<template>
  <AppOverlay :title="`Delete this ${kind}?`" size="small" @close="emit('close')">
    <p>This cannot be undone.</p>
    <p v-if="deleting.errors.form" class="error" role="alert">{{ deleting.errors.form }}</p>
    <div class="buttons">
      <AppButton variant="raised" autofocus @click="emit('close')">Cancel</AppButton>
      <AppButton variant="danger" :disabled="deleting.sending" @click="deleting.send()">Delete</AppButton>
    </div>
  </AppOverlay>
</template>

<style scoped>
p {
  margin: 0;
  color: var(--color-text-muted);
}

.error {
  margin-top: 12px;
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}

.buttons {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
  gap: 10px;
}
</style>
