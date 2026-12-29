<script setup lang="ts">
// The purple light on a book that its owner is reading. It lies on one side of the book, as large as the element around
// it and with the same round corners, so that nothing of it is beside the book. That element needs a position and, as
// `--width`, how wide it is. It never moves by itself, and phones draw it only once.
</script>

<template>
  <span class="tint" aria-hidden="true" />
</template>

<style scoped>
/* A film of color, and light that comes from the edges and gets softer towards the middle. */
.tint {
  /* The bright line along the edges. BookSpine has a thicker one. */
  --line: calc(var(--width) * 0.02);

  position: absolute;
  border-radius: inherit;
  background: var(--color-reading);
  box-shadow:
    inset 0 0 calc(var(--line) * 3) var(--line) color-mix(in srgb, var(--color-accent) 40%, var(--color-text)),
    inset 0 0 calc(var(--width) * 0.34) calc(var(--width) * 0.03) var(--color-accent);
  inset: 0;
  pointer-events: none;
}
</style>
