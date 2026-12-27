<script setup lang="ts">
// What to do with a cover that was just made: put it on the book that it was made for, or keep it.
import { reactive, useTemplateRef } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'

const { use } = defineProps<{
  /** Puts it on the book, if there is one. */
  use?: () => Promise<FormErrors | undefined>
}>()
const emit = defineEmits<{
  /** The cover stays in the collection, and is not on the book yet. */
  later: []
}>()

const using = reactive(useSending(async () => use!()))
const buttons = useTemplateRef('buttons')

defineExpose({
  focus: () => buttons.value!.querySelector('button')!.focus({ preventScroll: true }),
  /** The same as the button, but not while the cover is being put on the book. */
  keep: () => using.sending || emit('later'),
  isSending: () => using.sending,
})
</script>

<template>
  <div class="choice">
    <p v-if="using.errors.form" class="problem" role="alert">{{ using.errors.form }}</p>
    <p v-if="!use">Take a book off your shelf and choose “Change cover” to use it.</p>
    <div ref="buttons" class="buttons">
      <template v-if="use">
        <AppButton :disabled="using.sending" @click="using.send()">Put it on the book</AppButton>
        <AppButton variant="outlined" :disabled="using.sending" @click="emit('later')">Keep for later</AppButton>
      </template>
      <AppButton v-else @click="emit('later')">Done</AppButton>
      <slot :sending="using.sending" />
    </div>
  </div>
</template>

<style scoped>
.choice {
  display: grid;
  gap: 16px;
}

p {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.9375rem;
  line-height: 1.4;
  text-align: center;
  text-wrap: balance;
}

.problem {
  color: var(--color-danger);
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.buttons > :deep(button) {
  flex: 1 1 auto;
  padding-inline: 18px;
}
</style>
