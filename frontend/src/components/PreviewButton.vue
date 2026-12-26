<script setup lang="ts">
// Opens the preview of a book. Google asks for exactly this button, unchanged:
// https://developers.google.com/books/branding
</script>

<template>
  <button type="button"><img src="/google-preview.png" alt="Google Preview" width="88" height="31" /></button>
</template>

<style scoped>
/* The space around the picture can be clicked too, as fingers need more than its height. */
button {
  display: grid;
  min-height: 48px;
  padding: 0 8px;
  border: 0;
  border-radius: 8px;
  background: none;
  cursor: pointer;
  place-items: center;
}
</style>
