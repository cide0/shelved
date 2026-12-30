<script setup lang="ts">
// A small purple label that says something about a book.
defineProps<{
  text: string
  /** The path of an icon that is 24 pixels wide and drawn with lines. */
  icon: string
}>()
</script>

<template>
  <span class="label">
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path :d="icon" />
    </svg>
    <span>{{ text }}</span>
  </span>
</template>

<style scoped>
.label {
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

/*
 * In the font, the middle of the capitals is that of the line, and so level with the icon. On screens with big pixels,
 * there would be half a pixel above the text, which some places round up and others down.
 */
@media (max-resolution: 1.4dppx) {
  .label > :last-child {
    padding-top: 1px;
  }
}

svg {
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}
</style>
