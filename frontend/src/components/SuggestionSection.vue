<script setup lang="ts">
// A part of the recommendations, which loads on its own.
import { computed, useId } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import AppButton from './AppButton.vue'
import SearchingIcon from './SearchingIcon.vue'

const { loading } = defineProps<{
  title: string
  loading: { sending: boolean; errors: FormErrors; send: () => unknown }
}>()

const id = useId()
const problem = computed(() => loading.errors.form)
</script>

<template>
  <section :aria-labelledby="id">
    <h3 :id="id">{{ title }}</h3>
    <slot name="top" />
    <p v-if="loading.sending" class="searching" role="status"><SearchingIcon />Looking for books…</p>
    <template v-else-if="problem">
      <p role="alert">{{ problem }}</p>
      <AppButton variant="outlined" class="again" @click="loading.send()">Try again</AppButton>
    </template>
    <slot v-else />
  </section>
</template>

<style scoped>
h3 {
  margin: 0 0 12px;
  font-size: 1.125rem;
  font-weight: 700;
}

section > :deep(p) {
  margin: 0;
  color: var(--color-text-muted);
  line-height: 1.4;
}

.searching {
  display: flex;
  min-height: 44px;
  align-items: center;
  gap: 10px;
}

.again {
  margin-top: 14px;
}
</style>
