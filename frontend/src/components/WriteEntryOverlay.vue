<script setup lang="ts">
// The small window over the book in which a quote or a note is written or changed.
import { reactive, ref } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import { maxEntryText, readEntry, type Entry, type EntryForm, type EntryKind } from '../../../shared/entries.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'
import AppOverlay from './AppOverlay.vue'
import InputField from './InputField.vue'
import LongTextField from './LongTextField.vue'

const { kind, entry, save } = defineProps<{
  kind: EntryKind
  /** The one that is changed. */
  entry?: Entry
  /** Returns what is wrong. Otherwise it closes the window. */
  save: (form: EntryForm) => Promise<FormErrors | undefined>
}>()
const emit = defineEmits<{ close: [] }>()

const form = ref<EntryForm>({ text: entry?.text ?? '', page: entry ? String(entry.page) : '' })
const saving = reactive(
  useSending(async () => {
    const { entry: checked, errors } = readEntry(kind, form.value)
    return checked ? save(form.value) : errors
  }),
)
</script>

<template>
  <AppOverlay :title="`${entry ? 'Edit' : 'Add a'} ${kind}`" size="small" @close="emit('close')">
    <form novalidate @submit.prevent="saving.send">
      <div class="text">
        <LongTextField
          v-model="form.text"
          :label="kind === 'quote' ? 'Quote' : 'Note'"
          name="text"
          :max="maxEntryText"
          rows="5"
          autofocus
          :error="saving.errors.text"
        />
      </div>
      <div class="page">
        <InputField
          v-model="form.page"
          label="Page in the book"
          name="page"
          autocomplete="off"
          inputmode="numeric"
          :error="saving.errors.page"
        />
      </div>
      <p v-if="saving.errors.form" class="error" role="alert">{{ saving.errors.form }}</p>
      <div class="buttons">
        <AppButton variant="raised" @click="emit('close')">Cancel</AppButton>
        <AppButton type="submit" :disabled="saving.sending">Save</AppButton>
      </div>
    </form>
  </AppOverlay>
</template>

<style scoped>
form {
  display: grid;
  gap: 18px;
  grid-template-columns: minmax(0, 1fr);
}

/* As wide as a page number needs. */
.page :deep(input) {
  width: 130px;
}

/* On a phone that is held sideways, the buttons stay visible, also below texts about what is wrong. */
@media (max-height: 500px) {
  form {
    grid-template-columns: minmax(0, 1fr) 150px;
  }

  form > :not(.text, .page) {
    grid-column: 1 / -1;
  }

  .text :deep(textarea) {
    height: 70px;
  }
}

.buttons {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.error {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}
</style>
