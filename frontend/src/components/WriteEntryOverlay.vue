<script setup lang="ts">
// The small window over the book in which a quote or a note is written or changed.
import { reactive, ref, useId } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import { maxEntryText, readEntry, type Entry, type EntryForm, type EntryKind } from '../../../shared/entries.ts'
import { textScanner } from '../device.ts'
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

// Only for a new quote, which is what somebody copies from the page.
const scanner = kind === 'quote' && !entry ? textScanner() : undefined
const scanTips = {
  apple: 'Scan it: hold the empty field and choose “Scan Text”, maybe under “AutoFill”.',
  android: 'Scan it: on the Google keyboard, tap the four squares on top, then “Scan text”.',
}
const tipId = useId()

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
          :described-by="scanner ? tipId : undefined"
        />
      </div>
      <p v-if="scanner" :id="tipId" class="tip">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            d="M3 8V4a1 1 0 0 1 1-1h4M16 3h4a1 1 0 0 1 1 1v4M21 16v4a1 1 0 0 1-1 1h-4M8 21H4a1 1 0 0 1-1-1v-4M8 8.5h8M8 12h8M8 15.5h5"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          />
        </svg>
        {{ scanTips[scanner] }}
      </p>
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

  /* Next to the text, although the tip comes before it. */
  .text,
  .page {
    grid-row: 1;
  }

  .text :deep(textarea) {
    height: 70px;
  }
}

/* Closer to its field than the rest. */
.tip {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: -10px 0 0;
  color: var(--color-text-muted);
  font-size: 0.8125rem;
  line-height: 1.3;
}

.tip svg {
  flex: none;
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
