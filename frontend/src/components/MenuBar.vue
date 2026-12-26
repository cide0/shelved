<script setup lang="ts">
import { RouterLink } from 'vue-router'
import CoinBalance from './CoinBalance.vue'
import ProfileMenu from './ProfileMenu.vue'

const emit = defineEmits<{
  /** A click on the logo, also when the own shelf is already open. */
  home: []
  /** Opens the own wishlist. */
  wishlist: []
}>()
</script>

<template>
  <header>
    <RouterLink to="/" draggable="false" @click="emit('home')">
      <picture>
        <source
          srcset="/shelved-favicon.svg"
          media="(max-width: 759px), (max-height: 500px)"
          width="48"
          height="48"
        />
        <img src="/shelved-logo.svg" alt="shelved" width="137" height="30" draggable="false" />
      </picture>
    </RouterLink>
    <CoinBalance />
    <slot />
    <ProfileMenu @wishlist="emit('wishlist')" />
  </header>
</template>

<style scoped>
header {
  display: flex;
  align-items: center;
  padding: 12px 24px;
  gap: 12px;
}

/* Everything after the logo is on the right. */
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

@media (max-width: 759px) {
  header {
    padding: 12px 16px;
  }
}

@media (max-width: 359px) {
  header {
    gap: 8px;
  }
}

@media (max-height: 500px) {
  header {
    padding: 6px 16px;
  }
}
</style>
