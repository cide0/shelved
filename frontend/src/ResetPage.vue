<script setup lang="ts">
// The page behind a reset link. It also opens when somebody is logged in, for example the admin.
import { computed, reactive, ref, useTemplateRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import AppButton from './components/AppButton.vue'
import CenteredPage from './components/CenteredPage.vue'
import InputField from './components/InputField.vue'
import { useSending } from './sending.ts'
import { openResetLink, savePassword } from './session.ts'

const token = useRoute().params.token as string
const username = ref<string>()
const newPassword = ref('')

const opening = reactive(
  useSending(() => openResetLink(token, (answer) => (username.value = answer.username))),
)
const saving = reactive(useSending(() => savePassword(token, newPassword.value)))
void opening.send()

const problem = computed(() => opening.errors.form ?? saving.errors.form)
const title = computed(() => {
  if (opening.errors.link || saving.errors.link) return 'This link no longer works'
  if (saving.done) return 'Password changed'
  return username.value && 'Set a new password'
})

// The form with the focus is gone then. From here, screen readers read out what has happened.
const heading = useTemplateRef('heading')
watch(title, (_now, before) => before && heading.value!.focus(), { flush: 'post' })
</script>

<template>
  <CenteredPage>
    <h2 v-if="title" ref="heading" tabindex="-1">{{ title }}</h2>
    <form v-if="title === 'Set a new password'" novalidate @submit.prevent="saving.send">
      <p>
        for the account <strong>{{ username }}</strong>
      </p>
      <!-- Tells password managers whose password it is. With a hidden or read-only field, KeePassXC
           would put its icon over the eye, so this one is just very small and without colors. -->
      <input
        class="username"
        type="text"
        name="username"
        autocomplete="username"
        :value="username"
        tabindex="-1"
        aria-hidden="true"
      />
      <InputField
        v-model="newPassword"
        label="New password"
        type="password"
        name="new-password"
        autocomplete="new-password"
        hint="At least 8 characters"
        :error="saving.errors.newPassword"
      />
      <AppButton type="submit" :disabled="saving.sending">Save password</AppButton>
    </form>
    <template v-else-if="title">
      <p>
        {{ saving.done ? 'You can log in with it now.' : 'Contact an admin to get a new one.' }}
      </p>
      <!-- Replaces this address, which is of no use any more. -->
      <RouterLink v-slot="{ navigate }" to="/login" replace custom>
        <AppButton @click="navigate">Log in</AppButton>
      </RouterLink>
    </template>
    <p v-if="problem" class="error" role="alert">{{ problem }}</p>
  </CenteredPage>
</template>

<style scoped>
h2 {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.2;
  outline: none;
  text-align: center;
}

p {
  margin: 12px 0 24px;
  color: var(--color-text-muted);
  overflow-wrap: anywhere;
  text-align: center;
}

strong {
  color: var(--color-text);
  font-weight: 700;
}

button {
  width: 100%;
}

form {
  position: relative;
}

.username {
  position: absolute;
  top: 0;
  left: 0;
  width: 10px;
  height: 10px;
  padding: 0;
  border: 0;
  background: none;
  caret-color: transparent;
  color: transparent;
  cursor: default;
  outline: none;
}

form p {
  margin: 10px 0 20px;
}

form button {
  margin-top: 28px;
}

.error {
  margin: 20px 0 0;
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}
</style>
