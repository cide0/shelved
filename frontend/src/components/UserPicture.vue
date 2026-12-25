<script setup lang="ts">
// A user as a circle: with the profile picture, or the first letter of the username without one.
// The name has to be next to it or in the label around it, as screen readers skip the circle.
import type { User } from '../../../shared/accounts.ts'

defineProps<{
  user: Pick<User, 'id' | 'username' | 'picture'>
  /** The width and height in pixels. */
  size: number
}>()
</script>

<template>
  <span :style="{ '--size': `${size}px` }" aria-hidden="true">
    <!-- With each new picture the address changes, so browsers can keep the old ones. -->
    <img
      v-if="user.picture"
      :src="`/api/users/${user.id}/picture?v=${user.picture}`"
      alt=""
      loading="lazy"
      draggable="false"
    />
    <template v-else>{{ [...user.username][0]?.toUpperCase() }}</template>
  </span>
</template>

<style scoped>
span {
  display: grid;
  width: var(--size);
  height: var(--size);
  flex: none;
  overflow: hidden;
  border-radius: 50%;
  background: var(--color-surface-hover);
  color: var(--color-text);
  font-size: calc(var(--size) / 3 + 4px);
  font-weight: 700;
  place-items: center;
}

img {
  width: 100%;
  height: 100%;
}
</style>
