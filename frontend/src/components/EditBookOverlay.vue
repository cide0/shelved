<script setup lang="ts">
// The form for a book on the shelf: the same fields as for adding one, and a button that deletes it. For a
// borrowed book, it only has what the borrower says about it.
import { computed, inject, nextTick, reactive, ref, useId, useTemplateRef } from 'vue'
import { lentText, readIsbn, type Book, type OwnDetails, type PageForm } from '../../../shared/books.ts'
import { deleteBook, editBook, saveOpinion } from '../books.ts'
import { roomCheck } from '../room.ts'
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

const isBorrowed = book.loan?.kind === 'borrowed'
/** Who has the book, so that it can't be deleted. */
const borrower = isBorrowed ? undefined : book.loan?.person?.username

const { title, author, isbn, pages, owned, reading, timesRead, rating, comment } = book
const details = ref({ title, author, isbn: isbn ?? '', pages: pages ? String(pages) : '' })
const own = ref<OwnDetails & PageForm>({ owned, reading, timesRead, rating, comment, page: book.page ? String(book.page) : '' })

/** With the ISBN of another book, it is no longer the book at Google. The backend decides the same. */
const googleId = computed(() => {
  const next = readIsbn(details.value.isbn)
  return next && isbn && next !== isbn ? null : book.googleId
})

const formId = useId()
const room = inject(roomCheck, undefined)
const saving = reactive(
  useSending(async () => {
    const show = (saved: Book) => emit('saved', saved)
    const { owned, ...opinion } = own.value
    if (isBorrowed) return saveOpinion(book.id, opinion, show)
    const noRoom = room?.forEdited(book, Number(details.value.pages) || null)
    if (noRoom) return noRoom
    return editBook(book.id, { ...details.value, ...own.value, googleId: googleId.value }, show)
  }),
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
      <template v-if="!isBorrowed">
        <BookFields v-model="details" :errors="saving.errors" />
        <GoogleNote v-if="googleId"><GoogleLink :id="googleId" :title="details.title" /></GoogleNote>
      </template>
      <OwnFields v-model="own" :errors="saving.errors" :is-borrowed="isBorrowed" :pages="details.pages" />
      <p v-if="borrower" class="lent">{{ lentText(borrower, 'delete it') }}</p>
      <DeleteQuestion
        v-else-if="asking"
        question="Delete this book?"
        text="It will be gone from your shelf for good."
        :deleting="deleting.sending"
        @delete="deleting.send()"
        @cancel="cancel"
      />
      <AppButton v-else-if="!isBorrowed" ref="deleteButton" class="delete" variant="danger" @click="asking = true">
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

.lent {
  margin: 0;
  color: var(--color-text-muted);
  line-height: 1.4;
  overflow-wrap: anywhere;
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
