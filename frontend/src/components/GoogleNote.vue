<script setup lang="ts">
// What Google asks for next to everything that comes from Google Books:
// https://developers.google.com/books/branding
</script>

<template>
  <div class="note">
    <!-- Its own black letters need a light background. -->
    <img src="/powered-by-google.png" alt="Powered by Google" width="62" height="30" />
    <slot />
  </div>
</template>

<style scoped>
.note {
  display: flex;
  min-height: 44px;
  align-items: center;
  gap: 12px;
  color: var(--color-text-muted);
  font-size: 0.875rem;
}

img {
  box-sizing: content-box;
  flex: none;
  padding: 4px 8px;
  border-radius: 4px;
  background: var(--color-text);
}
</style>
