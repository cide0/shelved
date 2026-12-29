<script setup lang="ts">
import { useTemplateRef } from 'vue'
import HomeLink from './HomeLink.vue'
import ProfileMenu from './ProfileMenu.vue'
import RecommendationsButton from './RecommendationsButton.vue'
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
    <HomeLink @click="emit('home')" />
    <ShopButton @spin="wheel?.open()" />
    <WheelButton ref="wheel" />
    <RecommendationsButton />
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

/* On phones, it is below the shelf, and the space between all of its buttons is the same. */
@media (max-width: 759px), (max-height: 500px) {
  header {
    order: 1;
    justify-content: space-between;
  }

  header > :deep(a) {
    margin-right: 0;
  }

  /* The slot has the plus, which is to the left of the wheel here. */
  header > :deep(.wheel),
  header > :deep(.recommendations),
  header > :deep(.menu) {
    order: 1;
  }
}

/* Stays clear of the line at the lower edge of iPhones. */
@media (max-width: 759px) {
  header {
    padding: 12px 16px max(12px, env(safe-area-inset-bottom));
  }
}

@media (max-width: 479px) {
  header {
    gap: 8px;
  }
}

/* All are equally large, but gray that hardly stands out from the dark page looks smaller than the purple button.
   So here the gray ones are lighter than elsewhere. ShopButton.vue does the same. */
header > :deep(.neutral),
header :deep(.menu > button) {
  background: var(--color-surface-hover);
}

/* The button behind it has the color, also with the mouse over it. */
header :deep(.menu > button > :first-child) {
  background: none;
}

header > :deep(.neutral:active),
header :deep(.menu > button:active) {
  background: color-mix(in srgb, var(--color-surface-hover), var(--color-text) 10%);
}

@media (hover: hover) {
  header > :deep(.neutral:hover),
  header :deep(.menu > button:hover) {
    background: color-mix(in srgb, var(--color-surface-hover), var(--color-text) 10%);
  }
}

/* The logo and all buttons get smaller together, but not those in the overlays that belong to them. ShopButton.vue does the same. */
@media (max-width: 379px) {
  header {
    --button: 44px;

    gap: 6px;
  }

  header > :deep(a img),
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
    padding: 6px 16px max(6px, env(safe-area-inset-bottom));
  }
}
</style>
