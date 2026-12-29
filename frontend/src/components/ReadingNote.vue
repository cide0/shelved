<script setup lang="ts">
// Says that the owner of a book, or whoever has borrowed it, is reading it.
</script>

<template>
  <span class="reading">
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="M12 6.5C10 5 7 4.5 3 4.5v13.5c4 0 7 .5 9 2 2-1.5 5-2 9-2V4.5c-4 0-7 .5-9 2zm0 0V20" />
    </svg>
    <span>Currently reading</span>
  </span>
</template>

<style scoped>
.reading {
  display: inline-flex;
  height: 24px;
  align-items: center;
  padding: 0 10px 0 8px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-accent) 18%, transparent);
  color: var(--color-accent);
  font-size: 0.8125rem;
  font-weight: 600;
  gap: 6px;
  line-height: 1;
  white-space: nowrap;
}

/* Puts the middle of the visible letters in the middle, not the one of the line. */
.reading > :last-child {
  padding-bottom: 0.23em;
}

svg {
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-linejoin: round;
  stroke-width: 2;
}
</style>
