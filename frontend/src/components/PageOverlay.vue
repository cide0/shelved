<script setup lang="ts">
// Asks for the page that the user is on, after they have marked a book as being read, or to type it in on a phone.
import { inject, reactive, ref } from 'vue'
import type { Book } from '../../../shared/books.ts'
import { bookProgress } from '../bookmarks.ts'
import { useDoubleClicks } from '../removing.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'
import AppOverlay from './AppOverlay.vue'
import PageField from './PageField.vue'

const { book, isStart } = defineProps<{
  book: Book
  /** They have just started to read it. */
  isStart?: boolean
}>()
const emit = defineEmits<{ close: [] }>()

const progress = inject(bookProgress)!
const before = progress.pageOf(book)
const page = ref(before ? String(before) : '')
const saving = reactive(
  useSending(async () => {
    const errors = await progress.setPage(book, page.value, Boolean(isStart))
    if (!errors) emit('close')
    return errors
  }),
)

// A quick second tap was still meant for what opened it.
const { justChanged, skipDoubleClick } = useDoubleClicks()
justChanged()
</script>

<template>
  <AppOverlay title="What page are you on?" size="small" @click.capture="skipDoubleClick" @close="emit('close')">
    <form novalidate @submit.prevent="saving.send">
      <p>{{ book.title }}</p>
      <PageField v-model="page" :pages="book.pages" :error="saving.errors.page" autofocus />
      <p v-if="saving.errors.form" class="error" role="alert">{{ saving.errors.form }}</p>
      <div class="buttons">
        <AppButton variant="raised" @click="emit('close')">{{ isStart ? 'Skip' : 'Cancel' }}</AppButton>
        <AppButton type="submit" :disabled="saving.sending">Save</AppButton>
      </div>
    </form>
  </AppOverlay>
</template>

<style scoped>
form {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
}

p {
  margin: 0;
  color: var(--color-text-muted);
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.error {
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}

.buttons {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}
</style>
