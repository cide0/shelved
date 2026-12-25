<script setup lang="ts">
import type { FormErrors } from '../../../shared/accounts.ts'
import { maxText, type BookForm } from '../../../shared/books.ts'
import InputField from './InputField.vue'

defineProps<{ errors: FormErrors }>()
const book = defineModel<Pick<BookForm, 'title' | 'author' | 'isbn' | 'pages'>>({ required: true })
</script>

<template>
  <InputField v-model="book.title" label="Title" name="title" autocomplete="off" :maxlength="maxText" :error="errors.title" />
  <InputField v-model="book.author" label="Author" name="author" autocomplete="off" :maxlength="maxText" :error="errors.author" />
  <div class="row">
    <InputField v-model="book.isbn" label="ISBN" name="isbn" autocomplete="off" spellcheck="false" :error="errors.isbn" />
    <InputField v-model="book.pages" label="Pages" name="pages" autocomplete="off" inputmode="numeric" :error="errors.pages" />
  </div>
</template>

<style scoped>
.row {
  display: grid;
  gap: 18px 12px;
  grid-template-columns: minmax(0, 1fr) 104px;
}

/* An ISBN needs the space more. */
@media (max-width: 380px) {
  .row {
    grid-template-columns: minmax(0, 1fr) 72px;
  }
}

/* An ISBN with hyphens does not fit next to the pages any longer. */
@media (max-width: 350px) {
  .row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
