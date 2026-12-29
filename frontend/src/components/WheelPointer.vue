<script setup lang="ts">
import { isCalm } from '../device.ts'

const shape = 'M17 45 L4.5 13.5 A13 13 0 1 1 29.5 13.5 Z'
</script>

<template>
  <!-- Golden, with a band of light that runs over it. The pegs of the wheel knock it aside. -->
  <svg viewBox="0 -4 34 50" aria-hidden="true">
    <defs>
      <linearGradient id="wheel-pointer-gold" gradientUnits="userSpaceOnUse" x1="-6.5" y1="11.5" x2="40.5" y2="28.5">
        <stop offset="0" class="deep" />
        <stop offset="0.3" class="gold" />
        <stop offset="0.5" class="bright" />
        <stop offset="0.7" class="gold" />
        <stop offset="1" class="deep" />
      </linearGradient>
      <linearGradient id="wheel-pointer-light" gradientUnits="userSpaceOnUse" x1="-11.2" y1="9.8" x2="45.2" y2="30.2">
        <stop offset="0.4" class="bright" stop-opacity="0" />
        <stop offset="0.46" class="bright" />
        <stop offset="0.5" class="shine" />
        <stop offset="0.54" class="bright" />
        <stop offset="0.6" class="bright" stop-opacity="0" />
        <!-- CSS can't move a gradient. -->
        <animateTransform
          v-if="!isCalm()"
          attributeName="gradientTransform"
          type="translate"
          values="-33.8 -12.2; 33.8 12.2; 33.8 12.2"
          keyTimes="0; 0.7; 1"
          calcMode="spline"
          keySplines="0.42 0 0.58 1; 0 0 1 1"
          dur="2.6s"
          repeatCount="indefinite"
        />
      </linearGradient>
    </defs>
    <path :d="shape" fill="url(#wheel-pointer-gold)" class="edge" />
    <path :d="shape" fill="url(#wheel-pointer-light)" />
    <circle cx="17" cy="12" r="4.2" class="pin edge" />
  </svg>
</template>

<style scoped>
.deep {
  stop-color: var(--color-gold-deep);
}

.gold {
  stop-color: var(--color-gold);
}

.bright {
  stop-color: var(--color-gold-bright);
}

.shine {
  stop-color: var(--color-gold-shine);
}

.edge {
  stroke: var(--color-gold-deep);
  stroke-width: 1.5;
}

.pin {
  fill: var(--color-surface-raised);
}
</style>
