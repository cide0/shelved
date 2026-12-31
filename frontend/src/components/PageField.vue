<script setup lang="ts">
// The field in a form for the page that the user is on. An empty one means the start of the book.
import { maxPages } from '../../../shared/books.ts'
import InputField from './InputField.vue'

defineProps<{
  /** How many the book has, if that is known. */
  pages: number | null
  error?: string
  autofocus?: boolean
}>()
const page = defineModel<string>({ required: true })
</script>

<template>
  <InputField
    v-model="page"
    label="The page you’re on"
    name="page"
    inputmode="numeric"
    autocomplete="off"
    placeholder="0"
    :maxlength="String(maxPages).length"
    :hint="`${pages ? `Of ${pages} pages. ` : ''}Only you can see it.`"
    :error="error"
    :autofocus="autofocus"
  />
</template>
