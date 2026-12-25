<script setup lang="ts">
import { useId } from 'vue'
import IconButton from './IconButton.vue'

const { max } = defineProps<{ label: string; max: number }>()
const value = defineModel<number>({ required: true })

const id = useId()

function change(step: number) {
  value.value = Math.min(max, Math.max(0, value.value + step))
}
</script>

<template>
  <div class="count" role="group" :aria-labelledby="id">
    <span :id="id" class="label">{{ label }}</span>
    <!-- Not disabled at the ends, as a disabled button loses the focus. -->
    <IconButton label="One time less" :aria-disabled="value === 0" @click="change(-1)">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 12h12" /></svg>
    </IconButton>
    <output aria-live="polite">{{ value }}</output>
    <IconButton label="One more time" :aria-disabled="value === max" @click="change(1)">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 12h12M12 6v12" /></svg>
    </IconButton>
  </div>
</template>

<style scoped>
.count {
  display: flex;
  align-items: center;
}

.label {
  flex: 1;
  font-size: 0.875rem;
  font-weight: 600;
}

output {
  width: 40px;
  font-size: 1.125rem;
  font-weight: 700;
  text-align: center;
}

[aria-disabled='true'] {
  color: var(--color-border);
  cursor: not-allowed;
}

path {
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
}
</style>
