<script setup lang="ts">
// A choice between bookmarks, each with its picture. Those that the user hasn't won yet can only be looked at.
import { useId } from 'vue'
import { bookmarkNames, type Bookmark } from '../../../shared/bookmarks.ts'
import { bookmarkSize, pictureOf } from '../bookmarks.ts'

defineProps<{
  /** Says what is chosen here. */
  label: string
  options: Bookmark[]
  /** Those that the user has. */
  usable: Bookmark[]
  /** Shows only their upper part, where there is less room. */
  short?: boolean
}>()
const chosen = defineModel<Bookmark>()
const name = useId()
</script>

<template>
  <div class="choice" :class="{ short }" role="radiogroup" :aria-label="label">
    <label v-for="bookmark in options" :key="bookmark" :class="{ locked: !usable.includes(bookmark) }">
      <input v-model="chosen" type="radio" :name="name" :value="bookmark" :disabled="!usable.includes(bookmark)" />
      <span class="picture">
        <img :src="pictureOf(bookmark)" :width="bookmarkSize.width" :height="bookmarkSize.height" alt="" draggable="false" />
      </span>
      <span class="name">{{ bookmarkNames[bookmark] }}<span v-if="!usable.includes(bookmark)" class="hidden">, not won yet</span></span>
      <svg v-if="!usable.includes(bookmark)" class="badge" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="M6.5 11h11v8.5h-11zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
      </svg>
      <svg v-else-if="chosen === bookmark" class="badge on" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="m6 12.5 4 4L18 8" />
      </svg>
    </label>
  </div>
</template>

<style scoped>
.choice {
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(auto-fill, minmax(max(76px, 15%), 1fr));
}

label {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 12px 4px 10px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  cursor: pointer;
  gap: 8px;
}

label:has(:checked) {
  background: color-mix(in srgb, var(--color-accent) 22%, var(--color-surface-raised));
  box-shadow: inset 0 0 0 2px var(--color-accent);
}

label:has(:focus-visible) {
  outline: 2px solid var(--color-text);
  outline-offset: 2px;
}

.locked {
  background: var(--color-background);
  cursor: default;
}

/* The whole tile stands for it. */
input {
  position: absolute;
  margin: 0;
  cursor: inherit;
  inset: 0;
  opacity: 0;
}

.picture {
  display: block;
  filter: drop-shadow(0 4px 6px color-mix(in srgb, var(--color-shadow) 55%, transparent));
  pointer-events: none;
}

img {
  display: block;
  width: 46px;
  height: auto;
}

.short .picture {
  --high: 92px;

  overflow: hidden;
  height: var(--high);
  mask-image: linear-gradient(var(--color-shadow) 78%, transparent);
}

/* The picture ends above the place for the number of the page. */
.short img {
  width: calc(0.73 * var(--high));
}

.name {
  display: grid;
  min-height: 2lh;
  color: var(--color-text-muted);
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.2;
  place-items: center;
  text-align: center;
}

label:has(:checked) .name {
  color: var(--color-text);
}

.badge {
  position: absolute;
  top: 6px;
  right: 6px;
  border-radius: 50%;
  background: var(--color-surface-hover);
  color: var(--color-text);
  pointer-events: none;
}

.on {
  background: var(--color-accent);
  color: var(--color-on-accent);
}

path {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.2;
}

@media (hover: hover) {
  label:not(.locked, :has(:checked)):hover {
    background: var(--color-surface-hover);
  }
}
</style>
