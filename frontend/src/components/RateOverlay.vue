<script setup lang="ts">
// After a book was read for the first time, the user can say how it was. Closing it changes nothing.
import { reactive, ref } from 'vue'
import { maxComment, type Book } from '../../../shared/books.ts'
import type { BookActions } from '../bookActions.ts'
import { useDoubleClicks } from '../removing.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'
import AppOverlay from './AppOverlay.vue'
import LongTextField from './LongTextField.vue'
import StarRating from './StarRating.vue'

const { book, actions } = defineProps<{ book: Book; actions: BookActions }>()
const emit = defineEmits<{ close: [] }>()

const rating = ref(book.rating)
const comment = ref(book.comment)

function close() {
  // What went wrong was here.
  actions.forget(book.id)
  emit('close')
}
const saving = reactive(
  useSending(async () => {
    const errors = await actions.setRating(book, rating.value, comment.value)
    if (!errors) close()
    return errors
  }),
)

// A quick second tap was still meant for the menu.
const { justChanged, skipDoubleClick } = useDoubleClicks()
justChanged()
</script>

<template>
  <AppOverlay title="How was it?" size="small" @click.capture="skipDoubleClick" @close="close">
    <form novalidate @submit.prevent="saving.send">
      <p>{{ book.title }}</p>
      <StarRating v-model="rating" />
      <LongTextField v-model="comment" label="Your comment" name="comment" :max="maxComment" :error="saving.errors.comment" />
      <p v-if="saving.errors.form" class="error" role="alert">{{ saving.errors.form }}</p>
      <div class="buttons">
        <AppButton variant="raised" @click="close">Skip</AppButton>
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
