<script setup lang="ts">
// The form of the login page and the sign-up page.
import { nextTick, ref, useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'
import type { FormErrors } from '../../../shared/accounts.ts'
import { logIn } from '../session.ts'
import AppButton from './AppButton.vue'
import CenteredPage from './CenteredPage.vue'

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
  <CenteredPage>
    <form ref="form" novalidate @submit.prevent="send">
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
  </CenteredPage>
</template>

<style scoped>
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
</style>
