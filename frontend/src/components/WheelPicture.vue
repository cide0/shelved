<script setup lang="ts">
// A small wheel of fortune for the shop.
const round = (value: number) => value.toFixed(1)
/** The fields clockwise from the top. */
const fields = ['dark', 'gold', 'black', 'violet', 'dark', 'light', 'black', 'violet'].map((color, i) => {
  const [from, to] = [i - 0.5, i + 0.5].map((field) => {
    const angle = (field * Math.PI) / 4
    return `${round(60 + 50 * Math.sin(angle))} ${round(64 - 50 * Math.cos(angle))}`
  })
  return { color, path: `M60 64L${from}A50 50 0 0 1 ${to}z` }
})
</script>

<template>
  <svg viewBox="0 0 120 124" width="104" height="108" aria-hidden="true">
    <circle cx="60" cy="64" r="56" class="rim" />
    <path v-for="{ color, path } in fields" :key="path" :class="color" :d="path" />
    <circle cx="60" cy="64" r="51" class="ring" />
    <circle cx="60" cy="64" r="11" class="ring hub" />
    <path class="pointer" d="M60 29l-8-14a9 9 0 1 1 16 0z" />
    <circle cx="60" cy="11.5" r="3" class="dark" />
  </svg>
</template>

<style scoped>
svg {
  display: block;
}

.rim {
  fill: var(--color-surface-hover);
}

.dark {
  fill: var(--color-wheel-dark);
}

.gold {
  fill: var(--color-gold);
}

.black,
.hub {
  fill: var(--color-background);
}

.violet {
  fill: var(--color-wheel-deep);
}

.light {
  fill: var(--color-accent);
}

.ring {
  stroke: var(--color-border);
  stroke-width: 2;
}

.ring:not(.hub) {
  fill: none;
}

.pointer {
  fill: var(--color-gold-bright);
  stroke: var(--color-gold-deep);
  stroke-width: 1.5;
}
</style>
