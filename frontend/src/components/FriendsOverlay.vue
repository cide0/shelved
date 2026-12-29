<script setup lang="ts">
import { computed, reactive, ref, useTemplateRef, watch } from 'vue'
import type { Asked, Person } from '../../../shared/friends.ts'
import { copyFrom } from '../copying.ts'
import { isPhone } from '../device.ts'
import { askFriend, loadFriends, renewCode } from '../friends.ts'
import { textMatches, wordsOf } from '../matching.ts'
import { refresh, useLoadingAgain } from '../notifications.ts'
import { useRemoving } from '../removing.ts'
import { useSending } from '../sending.ts'
import AppOverlay from './AppOverlay.vue'
import FriendRow from './FriendRow.vue'
import IconButton from './IconButton.vue'
import InputField from './InputField.vue'
import SearchIcon from './SearchIcon.vue'

const emit = defineEmits<{ close: [] }>()

const friends = ref<Person[]>([])
const code = ref('')
const loading = reactive(
  useSending(() =>
    loadFriends((answer) => {
      friends.value = answer.friends
      code.value = answer.code
    }),
  ),
)
void loading.send()

// Somebody may have accepted a request. Those who are still there stay the same, also while their row asks something.
useLoadingAgain(() =>
  loadFriends((answer) => {
    if (loading.sending) return
    const known = new Map(friends.value.map((friend) => [friend.id, friend]))
    friends.value = answer.friends.map((friend) => known.get(friend.id) ?? friend)
  }),
)

const entered = ref('')
const asked = ref<Asked>()
const asking = reactive(
  useSending(async () => {
    const errors = await askFriend(entered.value, (answer) => (asked.value = answer))
    if (errors) return errors
    entered.value = ''
    if (!asked.value!.areFriends) return
    // The new friend can be seen in the list.
    search.value = ''
    // The other one had asked too, and that request is gone now.
    await Promise.all([loading.send(), refresh()])
  }),
)
const answer = computed(() => {
  if (!asking.done || !asked.value) return ''
  const { username, areFriends } = asked.value
  return areFriends ? `You and ${username} are friends now.` : `Your request was sent to ${username}.`
})

const field = useTemplateRef('field')
const copied = ref<'yes' | 'refused'>()
const renewing = reactive(
  useSending(() => {
    copied.value = undefined
    return renewCode((answer) => (code.value = answer.code))
  }),
)
async function copy() {
  renewing.done = false
  renewing.errors = {}
  copied.value = await copyFrom(field.value!.$el.querySelector('input'))
}
const note = computed(() => {
  if (copied.value === 'yes') return 'Code copied.'
  if (copied.value === 'refused') {
    return 'Your browser did not copy the code. It is selected now, so you can copy it yourself.'
  }
  return renewing.done ? 'This is your new code. The old one no longer works.' : ''
})

const search = ref('')
const found = computed(() => {
  const words = wordsOf(search.value)
  return friends.value.filter(({ username }) => textMatches(username, words))
})
const listNote = computed(() => {
  if (!loading.done || found.value.length) return ''
  if (friends.value.length) return 'No matching friends'
  return 'No friends here yet. Send someone your code, or enter theirs.'
})

/** During a search, the list keeps its height, so that the search field does not move while typing. */
const below = useTemplateRef('below')
const height = ref<string>()
watch(search, (now, before) => {
  if (!now) height.value = undefined
  else if (!before) height.value = `${below.value!.offsetHeight}px`
})

/** Esc first ends the search, and closes the overlay after that. */
function endSearch(event: KeyboardEvent) {
  if (!search.value) return
  event.preventDefault()
  search.value = ''
}

/** Enter closes the keyboard of a phone, which covers a part of the list. */
function submitSearch() {
  if (isPhone()) (document.activeElement as HTMLElement | null)?.blur()
}

const { list, end, remove, skipDoubleClick } = useRemoving(friends, found)
function showRemoved(friend: Person) {
  // It may say that both are friends now.
  asking.done = false
  void remove(friend)
}
</script>

<template>
  <AppOverlay title="Friends" @close="emit('close')">
    <!-- One block, as the overlay itself would squeeze its parts when there is little room. -->
    <div>
      <form class="part" novalidate @submit.prevent="asking.send" @input="asking.done = false">
        <div class="row">
          <InputField
            v-model="entered"
            label="Add a friend"
            placeholder="Enter a friend code"
            name="friend-code"
            autocomplete="off"
            autocapitalize="characters"
            autocorrect="off"
            spellcheck="false"
            enterkeyhint="send"
            :error="asking.errors.code ?? asking.errors.form"
          />
          <IconButton type="submit" variant="accent" label="Send a friend request">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <circle cx="10" cy="7.6" r="3.5" />
              <path d="M3.5 20a6.6 6 0 0 1 10.8-4.500M18.5 13.800v6.400M15.3 17h6.4" />
            </svg>
          </IconButton>
        </div>
        <p role="status">{{ answer }}</p>
      </form>

      <div class="part">
        <div class="row own">
          <InputField ref="field" :model-value="code" label="Your friend code" readonly />
          <template v-if="code">
            <IconButton label="Copy your friend code" @click="copy">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path d="M3.5 14.5v-10a1 1 0 0 1 1-1h10.5" />
                <rect x="9" y="9" width="11" height="11" rx="1.5" />
              </svg>
            </IconButton>
            <IconButton label="Get a new friend code" @click="renewing.send()">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                <path d="M20 11A8.2 8.2 0 0 0 5 7.500M4 13a8.2 8.2 0 0 0 15 3.500M4.5 3v5h5M19.5 21v-5h-5" />
              </svg>
            </IconButton>
          </template>
        </div>
        <p role="status">{{ note }}</p>
        <p v-if="renewing.errors.form" class="error" role="alert">{{ renewing.errors.form }}</p>
      </div>

      <p v-if="loading.errors.form" class="error" role="alert">{{ loading.errors.form }}</p>
      <form v-if="friends.length" class="search" role="search" @submit.prevent="submitSearch">
        <InputField
          v-model="search"
          label="Search your friends"
          label-hidden
          clearable
          placeholder="Search your friends"
          name="search-friends"
          autocomplete="off"
          autocapitalize="none"
          autocorrect="off"
          spellcheck="false"
          enterkeyhint="search"
          maxlength="200"
          @keydown.esc="endSearch"
        >
          <template #icon><SearchIcon /></template>
        </InputField>
      </form>
      <div ref="below" class="below" :style="{ minHeight: height }">
        <p ref="end" class="empty" role="status" tabindex="-1">{{ listNote }}</p>
        <!-- The others are only hidden, as one of them may just be on its way out. -->
        <ul v-if="friends.length" v-show="found.length" ref="list" @click.capture="skipDoubleClick">
          <FriendRow
            v-for="friend in friends"
            v-show="found.includes(friend)"
            :key="friend.id"
            :friend="friend"
            @visit="emit('close')"
            @removed="showRemoved(friend)"
          />
        </ul>
      </div>
    </div>
  </AppOverlay>
</template>

<style scoped>
/* A short text below a field uses the space before the next part, so that the overlay hardly moves. */
.part {
  min-height: 99px;
}

.part:has(p:not(:empty)) {
  padding-bottom: 14px;
}

.row {
  display: flex;
  gap: 8px;
}

.row > .field {
  min-width: 0;
  flex: 1;
}

/* Next to the field and not next to its label. */
.row > button {
  margin-top: calc(0.875rem * 1.2 + 8px);
}

.own :deep(input) {
  font-weight: 700;
  letter-spacing: 0.06em;
}

/* The whole code can be seen on small phones too. */
@media (max-width: 360px) {
  .own :deep(input) {
    padding-inline: 8px;
    letter-spacing: 0;
  }
}

svg {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

p {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.875rem;
  line-height: 1.2;
  overflow-wrap: anywhere;
}

.part p:not(:empty) {
  margin-top: 8px;
}

.empty {
  outline: none;
}

.empty:not(:empty) {
  margin-top: 4px;
  font-size: 1rem;
  line-height: 1.4;
}

.search ~ .below > .empty:not(:empty) {
  margin-top: 16px;
}

/* The margins inside belong to its height. */
.below {
  display: flow-root;
}

.error {
  color: var(--color-danger);
}

ul {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  margin: 12px 0 0;
  padding: 0;
  gap: 8px;
  list-style: none;
}
</style>
