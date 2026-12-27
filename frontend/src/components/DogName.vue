<script setup lang="ts">
// Gives the dog a name, or another one. An empty field takes it away.
import { ref } from 'vue'
import { maxDogName } from '../../../shared/dog.ts'
import { nameDog } from '../ownShelf.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'
import InputField from './InputField.vue'

const { name = '' } = defineProps<{ name?: string }>()
const emit = defineEmits<{ saved: [] }>()

const text = ref(name)
const { sending, errors, send } = useSending(async () => {
  const problems = text.value.trim() === name ? undefined : await nameDog(text.value)
  if (!problems) emit('saved')
  return problems
})
</script>

<template>
  <form @submit.prevent="send">
    <InputField
      v-model="text"
      label="Name of the dog"
      name="dogName"
      autocomplete="off"
      enterkeyhint="done"
      :maxlength="maxDogName"
      :error="errors.form"
    />
    <AppButton type="submit" :disabled="sending">Save</AppButton>
  </form>
</template>

<style scoped>
/* The field and the button are next to each other. A problem is below both. */
form {
  position: relative;
  width: min(300px, 100vw - 48px);
}

form :deep(.box) {
  margin-right: 92px;
}

form > button {
  position: absolute;
  /* Below the label. */
  top: 25px;
  right: 0;
  width: 84px;
  padding-inline: 8px;
}
</style>
