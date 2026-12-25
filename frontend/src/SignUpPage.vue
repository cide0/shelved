<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import type { FormErrors } from '../../shared/accounts.ts'
import AccountForm from './components/AccountForm.vue'
import InputField from './components/InputField.vue'
import RobotCheck from './components/RobotCheck.vue'

const username = ref('')
const password = ref('')
const captcha = ref('')
const working = ref(false)
const errors = ref<FormErrors>({})
const robotCheck = useTemplateRef('robotCheck')

// Each solution works only once. After a wrong name or password, it was not used yet.
function refused() {
  if (errors.value.captcha || errors.value.form) robotCheck.value?.reset()
}
</script>

<template>
  <AccountForm
    v-model:errors="errors"
    path="/sign-up"
    :fields="{ username, password, captcha }"
    button="Sign up"
    :other="{ text: 'Log in', to: '/login' }"
    :blocked="working"
    @refused="refused"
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
      autocomplete="new-password"
      hint="At least 8 characters"
      :error="errors.password"
    />
    <RobotCheck
      ref="robotCheck"
      v-model="captcha"
      v-model:working="working"
      v-model:error="errors.captcha"
    />
  </AccountForm>
</template>
