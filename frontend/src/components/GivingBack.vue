<script setup lang="ts">
// Marks a lent or borrowed book as given back. Afterwards, it asks the borrower whether the book stays on their shelf.
import { onUnmounted, reactive, useId } from 'vue'
import type { Book } from '../../../shared/books.ts'
import { giveBack, keepReturned, loanNews, removeReturned } from '../borrowing.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'

const { book } = defineProps<{ book: Book }>()
const emit = defineEmits<{
  /** It was given back, or stays on the shelf. */
  changed: [book: Book]
  /** It is gone from the shelf. */
  removed: []
}>()

let isGone = false
onUnmounted(() => (isGone = true))

type Action = 'give back' | 'keep' | 'remove'
let action: Action
const sending = reactive(
  useSending(async () => {
    // Nobody listens any longer if the user has already put the book back. The shelf then loads its books again.
    const tell = (event: () => void) => (isGone ? void loanNews.value++ : event())
    const show = (changed: Book) => tell(() => emit('changed', changed))
    const errors =
      action === 'give back'
        ? await giveBack(book, show)
        : action === 'keep'
          ? await keepReturned(book.id, show)
          : await removeReturned(book.id, () => tell(() => emit('removed')))
    // Something else may have happened to the book in the meantime.
    if (errors) loanNews.value++
    return errors
  }),
)

function send(chosen: Action) {
  if (sending.sending) return
  action = chosen
  void sending.send()
}

const id = useId()
</script>

<template>
  <!-- All of it is in the rows of the buttons around it. -->
  <div class="giving">
    <!-- The question gets the focus while the Enter key may still be held on the button before it. -->
    <div
      v-if="book.returnedFrom"
      class="question"
      role="group"
      :aria-labelledby="id"
      @keydown.enter="$event.repeat && $event.preventDefault()"
    >
      <p :id="id"><span>Keep it on your shelf as ‘read, but not owned’?</span></p>
      <AppButton @click="send('keep')">Keep it</AppButton>
      <AppButton variant="outlined" @click="send('remove')">Remove it</AppButton>
    </div>
    <AppButton v-else @click="send('give back')">Given back</AppButton>
    <p v-if="sending.errors.form" class="error" role="alert"><span>{{ sending.errors.form }}</span></p>
  </div>
</template>

<style scoped>
.giving,
.question {
  display: contents;
}

p {
  flex: 0 0 100%;
  margin: 0;
  color: var(--color-text);
  font-weight: 600;
  line-height: 1.25;
  text-wrap: balance;
}

/* Only as wide as the text, for the background that it gets on a zoomed book. */
p > span {
  display: inline-block;
}

/* Below everything else. */
.error {
  order: 1;
  color: var(--color-danger);
  font-size: 0.875rem;
  font-weight: 400;
}
</style>
