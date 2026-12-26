<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { RouterLink } from 'vue-router'
import ProfileMenu from './ProfileMenu.vue'
import ShopButton from './ShopButton.vue'
import WheelButton from './WheelButton.vue'

const emit = defineEmits<{
  /** A click on the logo, also when the own shelf is already open. */
  home: []
  /** Opens the own wishlist. */
  wishlist: []
}>()

const wheel = useTemplateRef('wheel')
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
    <ShopButton @spin="wheel?.open()" />
    <WheelButton ref="wheel" />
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

@media (max-width: 479px) {
  header {
    gap: 8px;
  }
}

/* The logo and all buttons get smaller together, but not those in the overlays that belong to them. ShopButton.vue does the same. */
@media (max-width: 379px) {
  header {
    --button: 44px;

    gap: 6px;
  }

  img,
  header > :deep(button:not([data-balance])),
  header :deep(.menu > button) {
    width: var(--button);
    height: var(--button);
  }

  header :deep(.menu > button > :first-child) {
    --size: var(--button) !important;
  }
}

@media (max-width: 349px) {
  header {
    --button: 40px;

    padding-inline: 12px;
  }
}

@media (max-height: 500px) {
  header {
    padding: 6px 16px;
  }
}
</style>
