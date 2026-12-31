<script setup lang="ts">
// The choice of the bookmark for all books that have none of their own. It is saved at once.
import { computed, onMounted, reactive, ref } from 'vue'
import { bookmarkNames, type Bookmark } from '../../../shared/bookmarks.ts'
import { loadBookmarks, ownBookmarks, saveStandard, usable } from '../bookmarks.ts'
import { useSending } from '../sending.ts'
import BookmarkChoice from './BookmarkChoice.vue'

const { all } = defineProps<{
  /** Also shows those that the user hasn't won yet. */
  all?: boolean
}>()

const problem = ref<string>()
onMounted(async () => (problem.value = (await loadBookmarks())?.form))

/** What was clicked last, until the backend has saved it. */
const chosen = ref<Bookmark>()
const saving = reactive(
  useSending(async () => {
    let errors
    // Another click may come while the last one is still being saved.
    for (let next = chosen.value; next && !errors; next = chosen.value === next ? undefined : chosen.value) {
      errors = await saveStandard(next)
    }
    chosen.value = undefined
    return errors
  }),
)
function choose(bookmark: Bookmark | undefined) {
  chosen.value = bookmark
  void saving.send()
}
const options = computed(() => (all ? (Object.keys(bookmarkNames) as Bookmark[]) : usable.value))
</script>

<template>
  <div class="standard">
    <BookmarkChoice
      v-if="ownBookmarks"
      label="Your usual bookmark"
      :options="options"
      :usable="usable"
      :short="!all"
      :model-value="chosen ?? ownBookmarks.standard"
      @update:model-value="choose"
    />
    <p v-if="saving.errors.form ?? problem" class="error" role="alert">{{ saving.errors.form ?? problem }}</p>
    <p class="hidden" role="status">{{ saving.done ? 'Saved.' : '' }}</p>
  </div>
</template>

<style scoped>
.standard {
  position: relative;
  display: grid;
  gap: 12px;
  grid-template-columns: minmax(0, 1fr);
}

p {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.2;
}

.error {
  color: var(--color-danger);
}
</style>
