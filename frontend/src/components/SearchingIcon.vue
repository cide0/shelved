<template>
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path d="M12 4a8 8 0 1 1-8 8" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2" />
  </svg>
</template>

<style scoped>
/* Without the turning, an open circle still looks unfinished. */
@media (prefers-reduced-motion: no-preference) {
  svg {
    animation: turn 0.8s linear infinite;
  }
}

@keyframes turn {
  to {
    rotate: 1turn;
  }
}
</style>
