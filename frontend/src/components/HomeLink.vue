<script setup lang="ts">
// The logo at the left of the bar at the top, which leads to the own shelf. Phones only have room for the icon, and
// the menu bar of the shelf is at the bottom there.
import { RouterLink } from 'vue-router'
</script>

<template>
  <RouterLink to="/" draggable="false">
    <picture>
      <source srcset="/shelved-favicon.svg" media="(max-width: 759px), (max-height: 500px)" width="48" height="48" />
      <img src="/shelved-logo.svg" alt="shelved" width="137" height="30" draggable="false" />
    </picture>
  </RouterLink>
</template>

<style scoped>
/* Everything after it is on the right. */
a {
  display: flex;
  min-height: 48px;
  align-items: center;
  margin-right: auto;
  border-radius: 24px;
}

a:focus-visible {
  outline-offset: 4px;
}

img {
  display: block;
}
</style>
