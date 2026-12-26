<script setup lang="ts">
// The box with something unknown in it. As a button, it is opened with a click.
import { useTemplateRef } from 'vue'

const box = useTemplateRef('box')
const lid = useTemplateRef('lid')
defineExpose({ box, lid })
</script>

<template>
  <button ref="box" type="button" aria-label="Open the box">
    <span ref="lid" class="lid"></span>
    <span class="front">
      <span class="tape"></span>
      <span class="mark" aria-hidden="true">?</span>
    </span>
  </button>
</template>

<style scoped>
button {
  width: 184px;
  height: 184px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transform-origin: 50% 100%;
}

button:disabled {
  cursor: default;
}

button:focus-visible {
  outline-offset: 8px;
}

.front {
  position: absolute;
  overflow: hidden;
  border-radius: 6px;
  background: linear-gradient(
    160deg,
    var(--color-cardboard),
    color-mix(in srgb, var(--color-cardboard), var(--color-cardboard-dark) 25%)
  );
  box-shadow:
    inset 0 -10px 0 color-mix(in srgb, var(--color-cardboard-dark) 40%, transparent),
    0 12px 26px color-mix(in srgb, var(--color-shadow) 60%, transparent);
  inset: 16% 0 0;
}

.tape {
  position: absolute;
  width: 20%;
  background: color-mix(in srgb, var(--color-oak-light) 60%, transparent);
  inset: 0 auto 0 40%;
}

.mark {
  position: absolute;
  display: grid;
  color: var(--color-ink-accent);
  font-size: 80px;
  font-weight: 900;
  inset: 0;
  line-height: 1;
  place-items: center;
}

.lid {
  position: absolute;
  z-index: 1;
  height: 15%;
  border-radius: 5px;
  background: linear-gradient(
    color-mix(in srgb, var(--color-cardboard), var(--color-oak-light) 45%),
    var(--color-cardboard)
  );
  box-shadow: 0 3px 0 var(--color-cardboard-dark);
  inset: 6% -5% auto;
}

@media (hover: hover) {
  button:enabled:hover {
    filter: brightness(1.05);
  }
}
</style>
