<script setup lang="ts">
import { nextTick, reactive, ref, useTemplateRef } from 'vue'
import { bookLanguages, type BookLanguage } from '../../../shared/recommendations.ts'
import { useSending } from '../sending.ts'
import { deleteAccount, savePicture, saveSettings, user } from '../session.ts'
import AppButton from './AppButton.vue'
import AppOverlay from './AppOverlay.vue'
import ChoiceSwitch from './ChoiceSwitch.vue'
import DeleteQuestion from './DeleteQuestion.vue'
import InputField from './InputField.vue'
import StandardBookmark from './StandardBookmark.vue'
import UserPicture from './UserPicture.vue'

const emit = defineEmits<{ close: [] }>()

const fileInput = useTemplateRef('fileInput')
const picture = reactive(
  useSending(async () => {
    const input = fileInput.value!
    const file = input.files![0]!
    // Otherwise choosing the same file again would do nothing.
    input.value = ''
    return savePicture(file)
  }),
)

const newName = ref(user.value!.username)
const username = reactive(
  useSending(async () => {
    const errors = await saveSettings('/me/username', { username: newName.value })
    // Without the spaces around it, for example.
    if (!errors) newName.value = user.value!.username
    return errors
  }),
)

/** What was clicked last, until the backend has saved it. */
const chosen = ref<BookLanguage>()
const language = reactive(
  useSending(async () => {
    let errors
    // Another click may come while the last one is still being saved.
    for (let next = chosen.value; next && !errors; next = chosen.value === next ? undefined : chosen.value) {
      errors = await saveSettings('/me/book-language', { language: next })
    }
    chosen.value = undefined
    return errors
  }),
)
function chooseLanguage(value: BookLanguage) {
  chosen.value = value
  void language.send()
}

const currentPassword = ref('')
const newPassword = ref('')
const password = reactive(
  useSending(async () => {
    const fields = { currentPassword: currentPassword.value, newPassword: newPassword.value }
    const errors = await saveSettings('/me/password', fields)
    if (!errors) currentPassword.value = newPassword.value = ''
    return errors
  }),
)

const asking = ref(false)
const deleteButton = useTemplateRef('deleteButton')
const account = reactive(useSending(deleteAccount))

async function cancel() {
  asking.value = false
  account.errors = {}
  await nextTick()
  deleteButton.value!.$el.focus()
}
</script>

<template>
  <AppOverlay title="Settings" @close="emit('close')">
    <div class="sections">
      <section>
        <h3>Profile picture</h3>
        <div class="row">
          <UserPicture v-if="user" :user="user" :size="112" />
          <div>
            <!-- With these types, iPhones convert their photos to JPEG. -->
            <input
              ref="fileInput"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              @change="picture.send()"
            />
            <AppButton variant="outlined" :disabled="picture.sending" @click="fileInput!.click()">
              Upload picture
            </AppButton>
            <p role="status">{{ picture.sending ? 'Uploading…' : picture.done ? 'Saved.' : '' }}</p>
            <p v-if="picture.errors.picture ?? picture.errors.form" class="error" role="alert">
              {{ picture.errors.picture ?? picture.errors.form }}
            </p>
          </div>
        </div>
      </section>

      <form novalidate @submit.prevent="username.send" @input="username.done = false">
        <InputField
          v-model="newName"
          label="Username"
          name="username"
          autocomplete="username"
          autocapitalize="none"
          spellcheck="false"
          :error="username.errors.username"
        />
        <div class="row">
          <AppButton type="submit" :disabled="username.sending">Save username</AppButton>
          <p role="status">{{ username.done ? 'Saved.' : '' }}</p>
        </div>
        <p v-if="username.errors.form" class="error" role="alert">{{ username.errors.form }}</p>
      </form>

      <section v-if="user">
        <h3>Language of recommended books</h3>
        <ChoiceSwitch
          label="Language of recommended books"
          :options="bookLanguages"
          :model-value="chosen ?? user.bookLanguage"
          @update:model-value="chooseLanguage"
        />
        <p role="status">{{ language.done ? 'Saved.' : '' }}</p>
        <p v-if="language.errors.form" class="error" role="alert">{{ language.errors.form }}</p>
      </section>

      <section>
        <h3>Your usual bookmark</h3>
        <StandardBookmark />
        <p>It sticks out of every book you’re reading, unless you choose another one in the book itself. Win more on the Wheel of Fortune.</p>
      </section>

      <form novalidate @submit.prevent="password.send" @input="password.done = false">
        <h3>Password</h3>
        <!-- Tells password managers whose password it is. -->
        <input type="text" name="username" autocomplete="username" :value="user?.username" readonly hidden />
        <InputField
          v-model="currentPassword"
          label="Current password"
          type="password"
          name="current-password"
          autocomplete="current-password"
          :error="password.errors.currentPassword"
        />
        <InputField
          v-model="newPassword"
          label="New password"
          type="password"
          name="new-password"
          autocomplete="new-password"
          :error="password.errors.newPassword"
        />
        <div class="row">
          <AppButton type="submit" :disabled="password.sending">Change password</AppButton>
          <p role="status">{{ password.done ? 'Changed.' : '' }}</p>
        </div>
        <p v-if="password.errors.form" class="error" role="alert">{{ password.errors.form }}</p>
      </form>

      <section v-if="!user?.isAdmin">
        <h3>Account</h3>
        <DeleteQuestion
          v-if="asking"
          question="Delete your account?"
          text="Your account and shelf will be gone for good."
          :deleting="account.sending"
          @delete="account.send()"
          @cancel="cancel"
        />
        <AppButton v-else ref="deleteButton" variant="danger" @click="asking = true">
          Delete account
        </AppButton>
        <p v-if="account.errors.form" class="error" role="alert">{{ account.errors.form }}</p>
      </section>
    </div>
  </AppOverlay>
</template>

<style scoped>
.sections {
  display: grid;
  gap: 28px;
}

section,
form {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
}

/* Not wider than its text. */
section > button {
  justify-self: start;
}

h3 {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 700;
  line-height: 1.2;
}

.row {
  display: flex;
  align-items: center;
  gap: 16px;
}

form .row {
  flex-wrap: wrap;
  row-gap: 8px;
}

p {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.875rem;
  line-height: 1.2;
}

/* The button is in the middle of the picture and stays there when a text appears below it. */
section .row {
  align-items: start;
}

/* The text uses the space before the next part, so that the overlay does not grow and move. */
section .row > div {
  margin-bottom: -20px;
  padding-top: 32px;
}

section .row p:not(:empty) {
  margin-top: 8px;
}

.error {
  color: var(--color-danger);
}

/* The errors have up to three lines here, and stay clearly apart from the next label. */
@media (max-width: 600px) {
  section .row {
    min-height: 128px;
  }

  section .row > div {
    margin-bottom: -12px;
  }
}

/* The button next to the picture still fits into one line. */
@media (max-width: 374px) {
  section .row {
    gap: 8px;
  }
}

/* Here it does not fit anymore, so it is below the picture. */
@media (max-width: 359px) {
  section .row {
    min-height: 204px;
    flex-direction: column;
    gap: 12px;
  }

  section .row > div {
    padding-top: 0;
  }
}
</style>
