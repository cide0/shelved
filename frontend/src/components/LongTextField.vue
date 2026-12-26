<script setup lang="ts">
// A field for a longer text. It tells the user when the text comes close to its limit.
import { computed } from 'vue'
import InputField from './InputField.vue'

defineOptions({ inheritAttrs: false })

const { max } = defineProps<{ label: string; max: number; error?: string }>()
const value = defineModel<string>({ required: true })

// These texts stay the same while typing, so that screen readers read each of them only once.
const hint = computed(() => {
  if (value.value.length >= max) return `Limit of ${max} characters reached.`
  if (value.value.length >= max - 50) return `Use at most ${max} characters.`
})
</script>

<template>
  <InputField v-bind="$attrs" v-model="value" :label="label" multiline :maxlength="max" :hint="hint" :error="error" />
  <p class="hidden" role="status">{{ hint }}</p>
</template>
