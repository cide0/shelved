<template>
  <p class="in-use">
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2" />
    </svg>
    In use
  </p>
</template>

<style scoped>
/* As high as the buttons next to it, and at the same height. The class wins over the texts of the shop. */
p.in-use {
  display: flex;
  min-height: 44px;
  align-items: center;
  justify-content: center;
  margin: auto 0 0;
  color: var(--color-accent);
  font-size: 1rem;
  font-weight: 700;
  gap: 8px;
  line-height: 1.35;
}
</style>
