<script setup lang="ts">
// The name of the dog above it, which looks like the box with the title of a book. It is not a part of the shelf, so it
// has the same size at every zoom.
defineProps<{
  /** Without one, it says how to give the dog a name. */
  name?: string
  hint: string
  /** The middle of its lower edge on the screen. */
  x: number
  y: number
  /** The part of the screen that shows the shelf. It never leaves it. */
  edges: DOMRect
}>()
</script>

<template>
  <Teleport to="body">
    <!-- Screen readers find the name on the button that pets the dog. -->
    <p
      class="tag"
      :class="{ hint: !name }"
      aria-hidden="true"
      dir="auto"
      :style="{
        '--x': `${x}px`,
        '--y': `${Math.min(y, edges.bottom - 8)}px`,
        '--left': `${edges.left + 8}px`,
        '--right': `${edges.right - 8}px`,
        '--top': `${edges.top + 8}px`,
      }"
    >
      {{ name || hint }}
    </p>
  </Teleport>
</template>

<style scoped>
.tag {
  position: fixed;
  top: var(--y);
  left: var(--x);
  width: max-content;
  max-width: min(280px, var(--right) - var(--left));
  margin: 0;
  padding: 8px 16px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  box-shadow: 0 16px 40px color-mix(in srgb, var(--color-shadow) 60%, transparent);
  font-weight: 700;
  line-height: 1.4;
  overflow-wrap: anywhere;
  pointer-events: none;
  text-align: center;
  text-wrap: balance;
  /* In the middle above the dog, if there is room. 100% is the size of the box. */
  translate: clamp(var(--left) - var(--x), -50%, var(--right) - var(--x) - 100%) max(-100%, var(--top) - var(--y));
}

.hint {
  color: var(--color-text-muted);
  font-size: 0.875rem;
  font-weight: 600;
}
</style>
