<script setup lang="ts">
// Says that the owner of a book, or whoever has borrowed it, is reading it.
import BookLabel from './BookLabel.vue'
</script>

<template>
  <BookLabel
    text="Currently reading"
    icon="M12 6.5C10 5 7 4.5 3 4.5v13.5c4 0 7 .5 9 2 2-1.5 5-2 9-2V4.5c-4 0-7 .5-9 2zm0 0V20"
  />
</template>
