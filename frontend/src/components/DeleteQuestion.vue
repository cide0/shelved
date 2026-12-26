<script setup lang="ts">
// Takes the place of what is about to be deleted, and asks before it is gone.
import { onMounted, useId, useTemplateRef } from 'vue'
import AppButton from './AppButton.vue'

const { action = 'Delete' } = defineProps<{
  question: string
  /** What will be gone. */
  text?: string
  /** What the button says that does it. */
  action?: string
  /** Blocks the buttons while the backend works. */
  deleting: boolean
}>()
const emit = defineEmits<{ delete: []; cancel: [] }>()

const id = useId()
const cancel = useTemplateRef('cancel')

// The button that opened the question is gone. From here, screen readers read out the question.
onMounted(() => cancel.value!.$el.focus())
</script>

<template>
  <div class="question" role="group" :aria-labelledby="id" :aria-describedby="text && `${id}-text`">
    <div class="text">
      <strong :id="id">{{ question }}</strong>
      <p v-if="text" :id="`${id}-text`">{{ text }}</p>
    </div>
    <AppButton variant="danger" :disabled="deleting" @click="emit('delete')">{{ action }}</AppButton>
    <AppButton ref="cancel" variant="outlined" :disabled="deleting" @click="emit('cancel')">
      Cancel
    </AppButton>
  </div>
</template>

<style scoped>
.question {
  display: flex;
  align-items: center;
  /* A little wider than the content around it. */
  margin-inline: -8px;
  padding: 12px;
  border-radius: 8px;
  background: var(--color-surface-raised);
  gap: 8px;
}

.text {
  min-width: 0;
  flex: 1;
  margin-right: 8px;
  overflow-wrap: anywhere;
  line-height: 1.25;
}

strong {
  font-weight: 700;
}

p {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.875rem;
  text-wrap: balance;
}

button {
  min-height: 44px;
  padding-inline: 18px;
}

@media (max-width: 600px) {
  .question {
    flex-wrap: wrap;
  }

  .text {
    flex-basis: 100%;
    margin: 0 0 4px;
  }
}
</style>
