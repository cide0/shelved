<script setup lang="ts">
// The form for the links of a book on the wishlist. It is also where the book can be taken off the list.
import { nextTick, reactive, ref, useTemplateRef } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import type { LinksForm, Wish } from '../../../shared/wishes.ts'
import { useSending } from '../sending.ts'
import { deleteWish } from '../wishes.ts'
import AppButton from './AppButton.vue'
import BookCover from './BookCover.vue'
import DeleteQuestion from './DeleteQuestion.vue'
import InputField from './InputField.vue'

const { wish } = defineProps<{ wish: Wish; errors: FormErrors }>()
const links = defineModel<LinksForm>({ required: true })
const emit = defineEmits<{ removed: [] }>()

const asking = ref(false)
const removeButton = useTemplateRef('removeButton')
const removing = reactive(
  useSending(async () => {
    const errors = await deleteWish(wish.id)
    if (!errors) emit('removed')
    return errors
  }),
)

async function cancel() {
  asking.value = false
  removing.errors = {}
  await nextTick()
  removeButton.value!.$el.focus()
}

const field = { type: 'text', inputmode: 'url', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: false } as const
</script>

<template>
  <form novalidate>
    <div class="book">
      <div class="picture"><BookCover :title="wish.title" :url="wish.coverUrl" :searching="false" /></div>
      <div class="text">
        <strong>{{ wish.title }}</strong>
        <span>{{ wish.author }}</span>
      </div>
    </div>
    <InputField v-bind="field" v-model="links.amazon" label="Amazon link" name="amazon" :error="errors.amazon" />
    <InputField v-bind="field" v-model="links.thalia" label="Thalia link" name="thalia" :error="errors.thalia" />
    <p>Clear a field to get the automatic link back.</p>
    <DeleteQuestion
      v-if="asking"
      question="Remove this book?"
      action="Remove"
      :deleting="removing.sending"
      @delete="removing.send()"
      @cancel="cancel"
    />
    <AppButton v-else ref="removeButton" class="remove" variant="danger" @click="asking = true">
      Remove from wishlist
    </AppButton>
    <p v-if="removing.errors.form" class="error" role="alert">{{ removing.errors.form }}</p>
  </form>
</template>

<style scoped>
form {
  display: grid;
  gap: 18px;
  grid-template-columns: minmax(0, 1fr);
}

.book {
  display: flex;
  align-items: center;
  gap: 20px;
}

.picture {
  width: 56px;
  flex: none;
}

.text {
  display: grid;
  min-width: 0;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

strong {
  font-size: 1.25rem;
  line-height: 1.2;
}

strong,
span {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

/* Not wider than its text. */
.remove {
  justify-self: start;
}

p {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.875rem;
  line-height: 1.2;
}

.error {
  color: var(--color-danger);
}
</style>
