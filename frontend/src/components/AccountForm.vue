<script setup lang="ts">
// The style that all pages around the login share: the logo and a form in one centered column.
import { nextTick, ref, useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'
import type { FormErrors } from '../../../shared/accounts.ts'
import { logIn } from '../session.ts'
import AppButton from './AppButton.vue'

const { path, fields, blocked } = defineProps<{
  /** The backend call that gets the fields. */
  path: string
  fields: object
  button: string
  /** The button that leads to the other page. */
  other: { text: string; to: string }
  blocked?: boolean
}>()
const errors = defineModel<FormErrors>('errors', { required: true })
const emit = defineEmits<{ refused: [] }>()

const form = useTemplateRef('form')
const sending = ref(false)

async function send() {
  if (sending.value || blocked) return
  sending.value = true
  errors.value = {}
  const found = await logIn(path, fields)
  sending.value = false
  if (!found) return
  errors.value = found
  emit('refused')
  await nextTick()
  form.value?.querySelector<HTMLElement>('[aria-invalid]')?.focus()
}
</script>

<template>
  <main>
    <form ref="form" novalidate @submit.prevent="send">
      <h1><img src="/shelved-logo.svg" alt="shelved" width="240" height="53" /></h1>
      <div class="fields"><slot /></div>
      <p v-if="errors.form" class="error" role="alert">{{ errors.form }}</p>
      <div class="buttons">
        <AppButton type="submit" :disabled="sending || blocked">{{ button }}</AppButton>
        <RouterLink v-slot="{ navigate }" :to="other.to" custom>
          <AppButton variant="outlined" :disabled="sending" @click="navigate">
            {{ other.text }}
          </AppButton>
        </RouterLink>
      </div>
      <slot name="note" />
    </form>
  </main>
</template>

<style scoped>
main {
  display: grid;
  min-height: calc(100dvh - 16px);
  margin: 8px;
  padding: 24px 20px;
  border-radius: 12px;
  background: var(--color-surface);
  place-items: center;
}

form {
  width: 100%;
  max-width: 360px;
}

h1 {
  margin: 0 0 52px;
  line-height: 0;
  text-align: center;
}

.fields,
.buttons {
  display: grid;
  gap: 20px;
}

.error {
  margin: 20px 0 0;
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}

.buttons {
  gap: 12px;
  margin-top: 28px;
}

@media (max-width: 600px) {
  h1 {
    margin-bottom: 48px;
  }

  img {
    width: 200px;
    height: auto;
  }
}
</style>
