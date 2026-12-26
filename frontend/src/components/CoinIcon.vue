<script setup lang="ts">
import { useId } from 'vue'

// The gradients need names of their own, as there can be several coins on a page.
const id = useId()
</script>

<template>
  <!-- Thick gold with a ribbed edge, a shining face and a raised bookmark. -->
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <defs>
      <linearGradient :id="`${id}-edge`">
        <stop offset="0" class="rim" />
        <stop offset="0.35" class="face" />
        <stop offset="1" class="rim" />
      </linearGradient>
      <linearGradient :id="`${id}-ring`" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" class="shine" />
        <stop offset="0.45" class="bright" />
        <stop offset="1" class="shade" />
      </linearGradient>
      <linearGradient :id="`${id}-face`" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" class="shade" />
        <stop offset="1" class="glint" />
      </linearGradient>
      <linearGradient :id="`${id}-mark`" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" class="mark" />
        <stop offset="1" class="bright" />
      </linearGradient>
      <clipPath :id="`${id}-edge-clip`"><path d="M.9 10.7v2.6a11.1 10 0 0 0 22.2 0v-2.6z" /></clipPath>
      <clipPath :id="`${id}-face-clip`"><ellipse cx="12" cy="11" rx="9.1" ry="8" /></clipPath>
    </defs>
    <path :fill="`url(#${id}-edge)`" d="M.9 10.7v2.6a11.1 10 0 0 0 22.2 0v-2.6z" />
    <path
      class="ribs"
      :clip-path="`url(#${id}-edge-clip)`"
      d="M1.14 12.78v2.8M1.86 14.77v2.8M2.91 16.44v2.8M4.22 17.83v2.8M5.71 18.94v2.8M7.40 19.80v2.8M9.18 20.37v2.8M11.05 20.66v2.8M12.95 20.66v2.8M14.82 20.37v2.8M16.60 19.80v2.8M18.29 18.94v2.8M19.78 17.83v2.8M21.09 16.44v2.8M22.14 14.77v2.8M22.86 12.78v2.8"
    />
    <ellipse cx="12" cy="10.7" rx="11.1" ry="10" :fill="`url(#${id}-ring)`" />
    <ellipse class="step" cx="12" cy="10.8" rx="9.2" ry="8.2" />
    <ellipse cx="12" cy="11" rx="9.1" ry="8" :fill="`url(#${id}-face)`" />
    <g :clip-path="`url(#${id}-face-clip)`">
      <path class="glare" d="M3 15 15 1h3.2L3 18.5zM3 21.2 20 2l1.3 1.3L4 22.6z" />
    </g>
    <path
      class="mark-shadow"
      transform="translate(1.2 .5) scale(.9)"
      d="M9.1 6.9h5.8a.8.8 0 0 1 .8.8v9c0 .5-.6.8-1 .5L12 15.2l-2.7 2c-.4.3-1 0-1-.5v-9a.8.8 0 0 1 .8-.8z"
    />
    <path
      :fill="`url(#${id}-mark)`"
      transform="translate(1.2 .05) scale(.9)"
      d="M9.1 6.9h5.8a.8.8 0 0 1 .8.8v9c0 .5-.6.8-1 .5L12 15.2l-2.7 2c-.4.3-1 0-1-.5v-9a.8.8 0 0 1 .8-.8z"
    />
  </svg>
</template>

<style scoped>
svg {
  --mark: color-mix(in srgb, var(--color-gold-shine) 40%, var(--color-text));
  --shade: color-mix(in srgb, var(--color-gold) 60%, var(--color-gold-deep));
  --groove: color-mix(in srgb, var(--color-gold-deep) 70%, var(--color-shadow));

  display: block;
  flex: none;
}

.mark {
  stop-color: var(--mark);
}

.shine {
  stop-color: var(--color-gold-shine);
}

.bright {
  stop-color: var(--color-gold-bright);
}

.glint {
  stop-color: color-mix(in srgb, var(--color-gold) 60%, var(--color-gold-bright));
}

.face {
  stop-color: var(--color-gold);
}

.shade {
  stop-color: var(--shade);
}

.rim {
  stop-color: var(--color-gold-deep);
}

.ribs {
  fill: none;
  stroke: var(--groove);
  stroke-width: 0.6;
}

.step {
  fill: var(--color-gold-deep);
}

.mark-shadow {
  fill: var(--groove);
}

.glare {
  fill: var(--mark);
  opacity: 0.2;
}
</style>
