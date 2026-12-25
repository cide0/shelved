<script setup lang="ts">
// A user in the list of the admin, with a new reset link or the question before deleting.
import { computed, nextTick, reactive, ref, useId, useTemplateRef } from 'vue'
import type { ResetLink, User } from '../../../shared/accounts.ts'
import { useSending } from '../sending.ts'
import { createResetLink, deleteUser } from '../session.ts'
import DeleteQuestion from './DeleteQuestion.vue'
import IconButton from './IconButton.vue'
import InputField from './InputField.vue'
import UserPicture from './UserPicture.vue'

const { user } = defineProps<{ user: User }>()
const emit = defineEmits<{ deleted: [] }>()

const link = ref<ResetLink>()
// The address the admin uses is also the right one for everybody else.
const address = computed(() => link.value && `${location.origin}/reset/${link.value.token}`)
const copied = ref<'yes' | 'refused'>()
const creating = reactive(
  useSending(() =>
    createResetLink(user.id, (created) => {
      link.value = created
      copied.value = undefined
    }),
  ),
)

const id = useId()
const text = computed(() => {
  if (copied.value === 'yes') return 'Link copied.'
  if (copied.value === 'refused') {
    return 'Your browser did not copy the link. It is selected now, so you can copy it yourself.'
  }
  if (link.value?.replaced) return 'This is a new link. The older one no longer works.'
  return 'Works once and for 24 hours.'
})

const row = useTemplateRef('row')
const keyButton = useTemplateRef('keyButton')
const copyButton = useTemplateRef('copyButton')
const field = useTemplateRef('field')

async function create() {
  await creating.send()
  // What appears below the last visible row would be out of sight.
  row.value?.scrollIntoView({ block: 'nearest' })
  // Only when the admin has not gone on to something else. In Safari, a click gives no focus.
  const { activeElement } = document
  const isHere = activeElement === keyButton.value?.$el || activeElement === document.body
  if (creating.done && isHere) copyButton.value?.$el.focus()
}

async function copy() {
  try {
    await navigator.clipboard.writeText(address.value!)
    copied.value = 'yes'
  } catch {
    // Not allowed, or the app is not opened over https.
    copied.value = 'refused'
    const input = field.value!.$el.querySelector('input') as HTMLInputElement
    input.focus()
    input.select()
  }
}

const asking = ref(false)
const deleteButton = useTemplateRef('deleteButton')
const deleting = reactive(useSending(() => deleteUser(user.id)))

async function remove() {
  await deleting.send()
  if (deleting.done) emit('deleted')
}

async function cancel() {
  asking.value = false
  deleting.errors = {}
  await nextTick()
  deleteButton.value!.$el.focus()
}
</script>

<template>
  <li ref="row" tabindex="-1">
    <template v-if="asking">
      <DeleteQuestion
        :question="`Delete ${user.username}?`"
        text="Account and shelf will be gone for good."
        :deleting="deleting.sending"
        @delete="remove"
        @cancel="cancel"
      />
      <p v-if="deleting.errors.form" class="error" role="alert">{{ deleting.errors.form }}</p>
    </template>
    <template v-else>
      <div class="row">
        <UserPicture :user="user" :size="44" />
        <span class="name">{{ user.username }}</span>
        <IconButton
          ref="keyButton"
          :label="`Create a reset link for ${user.username}`"
          @click="create"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="m11.2 12.3 9.3-9.3M16 7.5l3 3" />
            <circle cx="8" cy="15.5" r="4.5" />
          </svg>
        </IconButton>
        <IconButton
          v-if="!user.isAdmin"
          ref="deleteButton"
          variant="danger"
          :label="`Delete ${user.username}`"
          @click="asking = true"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.25 11v5M13.75 11v5" />
          </svg>
        </IconButton>
      </div>
      <div v-if="link" class="link">
        <InputField
          ref="field"
          :model-value="address!"
          :label="`Reset link for ${user.username}`"
          label-hidden
          readonly
        />
        <IconButton
          ref="copyButton"
          :label="`Copy the reset link for ${user.username}`"
          :aria-describedby="id"
          @click="copy"
        >
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M3.5 14.5v-10a1 1 0 0 1 1-1h10.5" />
            <rect x="9" y="9" width="11" height="11" rx="1.5" />
          </svg>
        </IconButton>
      </div>
      <p v-if="link" :id="id" role="status">{{ text }}</p>
      <p v-if="creating.errors.form" class="error" role="alert">{{ creating.errors.form }}</p>
    </template>
  </li>
</template>

<style scoped>
li {
  border-radius: 8px;
  /* Not below the search field. */
  scroll-margin-top: 48px;
}

/* The question is a little higher than a row. */
li:has(.question) {
  margin-block: -4px;
}

.row,
.link {
  display: flex;
  align-items: center;
  gap: 8px;
}

.row {
  min-height: 44px;
}

.name {
  min-width: 0;
  flex: 1;
  margin-left: 6px;
  overflow-wrap: anywhere;
  font-weight: 600;
  line-height: 1.25;
}

button {
  width: 44px;
  height: 44px;
  scroll-margin-top: 48px;
}

/* The key stays below the other keys when there is nothing to delete. */
.row button:only-of-type {
  margin-right: 52px;
}

svg {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

.link {
  margin: 10px 0 0 58px;
}

.link :deep(.field) {
  min-width: 0;
  flex: 1;
}

.link :deep(input) {
  height: 44px;
  text-overflow: ellipsis;
}

p {
  margin: 6px 0;
  padding-left: 58px;
  color: var(--color-text-muted);
  font-size: 0.875rem;
  line-height: 1.2;
}

/* Starts where the question starts. */
li:has(.question) p {
  padding-left: 0;
}

.error {
  color: var(--color-danger);
}
</style>
