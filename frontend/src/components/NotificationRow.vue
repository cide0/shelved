<script setup lang="ts">
import { reactive, ref, useTemplateRef } from 'vue'
import type { AppNotification } from '../../../shared/friends.ts'
import { answerRequest } from '../friends.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'
import UserPicture from './UserPicture.vue'

const { notification } = defineProps<{ notification: AppNotification }>()
const emit = defineEmits<{ answered: [] }>()

const row = useTemplateRef('row')
const answer = ref<'accept' | 'decline'>('accept')
const answering = reactive(useSending(() => answerRequest(notification.person.id, answer.value)))

async function send(chosen: typeof answer.value) {
  answer.value = chosen
  await answering.send()
  if (answering.done) emit('answered')
  // The buttons are gone.
  else if (document.activeElement === document.body) row.value!.focus()
}
</script>

<template>
  <li ref="row" tabindex="-1">
    <UserPicture :user="notification.person" :size="40" />
    <div class="body">
      <div class="line">
        <p>
          <strong>{{ notification.person.username }}</strong>
          {{ notification.kind === 'friend_request' ? 'would like to be your friend.' : 'accepted your friend request.' }}
        </p>
        <span v-if="notification.isNew" class="new">New</span>
      </div>
      <!-- When the request is gone, there is nothing left to answer. -->
      <div v-if="notification.kind === 'friend_request' && !answering.errors.request" class="buttons">
        <AppButton :disabled="answering.sending" @click="send('accept')">Accept</AppButton>
        <AppButton variant="outlined" :disabled="answering.sending" @click="send('decline')">Decline</AppButton>
      </div>
      <p v-if="answering.errors.request ?? answering.errors.form" class="error" role="alert">
        {{ answering.errors.request ?? answering.errors.form }}
      </p>
    </div>
  </li>
</template>

<style scoped>
li {
  display: flex;
  padding: 14px 8px;
  border-top: 1px solid var(--color-surface-hover);
  gap: 14px;
}

.body {
  display: grid;
  min-width: 0;
  flex: 1;
  align-self: center;
  gap: 12px;
}

.line {
  display: flex;
  align-items: start;
  gap: 12px;
}

p {
  min-width: 0;
  flex: 1;
  margin: 0;
  line-height: 1.375;
  overflow-wrap: anywhere;
}

strong {
  font-weight: 700;
}

.new {
  flex: none;
  margin-top: 1px;
  padding: 0 8px;
  border-radius: 10px;
  background: var(--color-badge);
  color: var(--color-background);
  font-size: 0.75rem;
  font-weight: 800;
  line-height: 20px;
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.error {
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}
</style>
