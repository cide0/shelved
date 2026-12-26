<script setup lang="ts">
// The form for a book on the shelf: the same fields as for adding one, and a button that deletes it.
import { computed, nextTick, reactive, ref, useId, useTemplateRef } from 'vue'
import { readIsbn, type Book, type OwnDetails } from '../../../shared/books.ts'
import { deleteBook, editBook } from '../books.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'
import AppOverlay from './AppOverlay.vue'
import BookFields from './BookFields.vue'
import DeleteQuestion from './DeleteQuestion.vue'
import GoogleLink from './GoogleLink.vue'
import GoogleNote from './GoogleNote.vue'
import OwnFields from './OwnFields.vue'

const { book } = defineProps<{ book: Book }>()
const emit = defineEmits<{ close: []; saved: [book: Book]; deleted: [] }>()

const { title, author, isbn, pages, owned, timesRead, rating, comment } = book
const details = ref({ title, author, isbn: isbn ?? '', pages: pages ? String(pages) : '' })
const own = ref<OwnDetails>({ owned, timesRead, rating, comment })

/** With the ISBN of another book, it is no longer the book at Google. The backend decides the same. */
const googleId = computed(() => {
  const next = readIsbn(details.value.isbn)
  return next && isbn && next !== isbn ? null : book.googleId
})

const formId = useId()
const saving = reactive(
  useSending(() =>
    editBook(book.id, { ...details.value, ...own.value, googleId: googleId.value }, (saved) => emit('saved', saved)),
  ),
)

const asking = ref(false)
const deleting = reactive(
  useSending(async () => {
    const errors = await deleteBook(book.id)
    if (!errors) emit('deleted')
    return errors
  }),
)
const deleteButton = useTemplateRef('deleteButton')

async function cancel() {
  asking.value = false
  deleting.errors = {}
  await nextTick()
  deleteButton.value!.$el.focus()
}
</script>

<template>
  <AppOverlay title="Edit book" @close="emit('close')">
    <form :id="formId" class="edit" novalidate @submit.prevent="saving.send">
      <BookFields v-model="details" :errors="saving.errors" />
      <GoogleNote v-if="googleId"><GoogleLink :id="googleId" :title="details.title" /></GoogleNote>
      <OwnFields v-model="own" :errors="saving.errors" />
      <DeleteQuestion
        v-if="asking"
        question="Delete this book?"
        text="It will be gone from your shelf for good."
        :deleting="deleting.sending"
        @delete="deleting.send()"
        @cancel="cancel"
      />
      <AppButton v-else ref="deleteButton" class="delete" variant="danger" @click="asking = true">
        Delete book
      </AppButton>
      <p v-if="deleting.errors.form" class="error" role="alert">{{ deleting.errors.form }}</p>
    </form>
    <template #footer>
      <div class="footer">
        <p v-if="saving.errors.form" class="error" role="alert">{{ saving.errors.form }}</p>
        <AppButton type="submit" :form="formId" :disabled="saving.sending || deleting.sending">Save</AppButton>
      </div>
    </template>
  </AppOverlay>
</template>

<style scoped>
form {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
}

/* Not wider than its text. */
.delete {
  justify-self: start;
}

.footer {
  display: grid;
  padding: 14px 24px 20px;
  border-top: 1px solid var(--color-surface-hover);
  gap: 12px;
}

.error {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}
</style>
