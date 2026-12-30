<script setup lang="ts">
// The answers of one player as dots. Each one leads to its quote in the list.
defineProps<{
  /** Whose answers they are, for screen readers. */
  label: string
  /** Whether each quote was right. */
  answers: boolean[]
}>()
const emit = defineEmits<{ choose: [quote: number] }>()
</script>

<template>
  <div class="dots" role="group" :aria-label="label">
    <button
      v-for="(isRight, i) in answers"
      :key="i"
      type="button"
      :class="isRight ? 'right' : 'wrong'"
      :aria-label="`Quote ${i + 1}: ${isRight ? 'right' : 'wrong'}`"
      @click="emit('choose', i)"
    >
      <!-- Not only the color tells them apart. -->
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path :d="isRight ? 'm6.5 12.5 4 4 7-8' : 'm8 8 8 8M16 8l-8 8'" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.dots {
  display: grid;
  width: 100%;
  max-width: 192px;
  margin: 0 auto;
  grid-template-columns: repeat(6, minmax(0, 1fr));
}

/* On very narrow phones, there are two rows. The size is that of the overlay. */
@container (max-width: 326px) {
  .dots {
    max-width: 108px;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

/* The space around a dot belongs to it, so that a finger can hit it. */
button {
  display: grid;
  height: 36px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: none;
  cursor: pointer;
  place-items: center;
}

svg {
  border-radius: 50%;
  fill: none;
  stroke: var(--color-surface);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 3.5;
}

.right svg {
  background: var(--color-success);
}

.wrong svg {
  background: var(--color-danger);
}

button:active svg {
  scale: 1.25;
}

@media (hover: hover) {
  button:hover svg {
    scale: 1.25;
  }
}

@media (prefers-reduced-motion: no-preference) {
  svg {
    transition: scale 0.15s;
  }
}
</style>
