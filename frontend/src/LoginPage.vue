<script setup lang="ts">
import { ref } from 'vue'
import type { FormErrors } from '../../shared/accounts.ts'
import AccountForm from './components/AccountForm.vue'
import InputField from './components/InputField.vue'

const username = ref('')
const password = ref('')
const errors = ref<FormErrors>({})
</script>

<template>
  <AccountForm
    v-model:errors="errors"
    path="/login"
    :fields="{ username, password }"
    button="Log in"
    :other="{ text: 'Sign up', to: '/sign-up' }"
  >
    <InputField
      v-model="username"
      label="Username"
      name="username"
      autocomplete="username"
      autocapitalize="none"
      spellcheck="false"
      :error="errors.username"
    />
    <InputField
      v-model="password"
      label="Password"
      type="password"
      name="password"
      autocomplete="current-password"
      :error="errors.password"
    />
    <template #note>
      <p>Forgot your password? Contact an admin.</p>
    </template>
  </AccountForm>
</template>

<style scoped>
p {
  margin: 28px 0 0;
  color: var(--color-text-muted);
  font-size: 0.875rem;
  text-align: center;
}
</style>
