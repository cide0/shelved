<script setup lang="ts">
// The front of a book, as wide as the element around it. Without a picture, or until it is loaded, it is a
// plain cover with the title. When the picture changes, the old one stays until the new one is loaded.
import { computed, ref, watch } from 'vue'
import SearchingIcon from './SearchingIcon.vue'

const { url, searching = undefined } = defineProps<{
  title: string
  url: string | null
  /** Whether a cover is still being looked for. If this is given, a circle turns until the picture is there. */
  searching?: boolean
  /** Only loads the picture when it is about to be seen. */
  lazy?: boolean
}>()

const loaded = ref<string>()
const broken = ref(false)
watch(
  () => url,
  () => (broken.value = false),
)
const pictures = computed(() => (url && !broken.value ? new Set([loaded.value ?? url, url]) : new Set<string>()))
const isWaiting = computed(() => {
  const hasPicture = pictures.value.size > 0
  return searching !== undefined && (searching || hasPicture) && !(hasPicture && loaded.value)
})
</script>

<template>
  <!-- The title is always next to it too. -->
  <div class="cover" aria-hidden="true">
    <SearchingIcon v-if="isWaiting" class="icon" />
    <span v-else>{{ title }}</span>
    <img
      v-for="picture in pictures"
      :key="picture"
      :src="picture"
      :class="{ waiting: picture !== loaded }"
      alt=""
      :loading="lazy ? 'lazy' : undefined"
      @load="picture === url && (loaded = picture)"
      @error="broken = true"
    />
  </div>
</template>

<style scoped>
.cover {
  position: relative;
  overflow: hidden;
  border-radius: 4px;
  aspect-ratio: 2 / 3;
  background: var(--color-surface-hover);
  box-shadow: 0 4px 10px color-mix(in srgb, var(--color-shadow) 45%, transparent);
  container-type: inline-size;
}

span {
  position: absolute;
  overflow: hidden;
  font-size: 15cqi;
  font-weight: 700;
  hyphens: auto;
  inset: 11cqi 6cqi 11cqi 15cqi;
  line-height: 1.1;
  overflow-wrap: anywhere;
}

/* Only after a moment, as most covers are there at once. */
.icon {
  position: absolute;
  color: var(--color-text-muted);
  inset: 0;
  margin: auto;
  transition: opacity 0.2s 0.3s;
}

@starting-style {
  .icon {
    opacity: 0;
  }
}

img {
  position: absolute;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.waiting {
  visibility: hidden;
}

/* The curved edge next to the spine. */
.cover::after {
  --light: color-mix(in srgb, var(--color-text) 28%, transparent);
  --dark: color-mix(in srgb, var(--color-shadow) 38%, transparent);

  position: absolute;
  background: linear-gradient(
    90deg,
    var(--dark),
    var(--light) 5%,
    var(--light) 7%,
    var(--dark) 9.5%,
    var(--light) 11%,
    transparent 16%
  );
  content: '';
  inset: 0;
}
</style>
