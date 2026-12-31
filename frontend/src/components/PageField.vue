<script setup lang="ts">
// The field in a form for the page that the user is on. An empty one means the start of the book.
import { computed, useId } from 'vue'
import PageStepper from './PageStepper.vue'

const { pages, error, autofocus } = defineProps<{
  /** How many the book has, if that is known. */
  pages: number | null
  error?: string
  autofocus?: boolean
}>()
const page = defineModel<string>({ required: true })

const id = useId()
const field = computed(() => ({ id, text: `${id}-text`, isInvalid: Boolean(error), autofocus }))
</script>

<template>
  <div class="field">
    <div class="text">
      <label :for="id">The page you’re on</label>
      <p v-if="error" :id="field.text" class="error" role="alert">{{ error }}</p>
      <p v-else :id="field.text">Only you can see it.</p>
    </div>
    <PageStepper :page="Number(page)" :pages="pages" :field="field" @change="page = String($event)" />
  </div>
</template>

<style scoped>
/* The text is above the number where both don't fit next to each other. */
.field {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  font-size: 0.875rem;
  gap: 10px 16px;
  line-height: 1.2;
}

.text {
  flex: 1 0 140px;
}

label {
  font-weight: 600;
}

p {
  margin: 6px 0 0;
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
}

.error {
  color: var(--color-danger);
}
</style>
