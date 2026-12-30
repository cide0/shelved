<script setup lang="ts">
// The search field above a list of friends.
import { isPhone } from '../device.ts'
import InputField from './InputField.vue'
import SearchIcon from './SearchIcon.vue'

const search = defineModel<string>({ required: true })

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
</script>

<template>
  <form role="search" @submit.prevent="submitSearch">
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
</template>
