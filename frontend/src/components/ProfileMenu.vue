<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import { logOut, user } from '../session.ts'
import IconButton from './IconButton.vue'

const menu = useTemplateRef('menu')
// Opened by the mouse, it closes when the mouse leaves. After a click, it stays open.
const opened = ref<'hover' | 'click'>()

// Stands in for a profile picture.
const letter = computed(() => [...(user.value?.username ?? '')][0]?.toUpperCase())

function close() {
  // The focus does not get lost together with the entries.
  if (menu.value!.querySelector('ul')?.contains(document.activeElement)) {
    menu.value!.querySelector('button')!.focus()
  }
  opened.value = undefined
}

let timer: ReturnType<typeof setTimeout> | undefined

function enter(event: PointerEvent) {
  if (event.pointerType === 'touch') return
  clearTimeout(timer)
  opened.value ??= 'hover'
}

// The mouse may take a shortcut beside the menu on its way to an entry.
function leave() {
  clearTimeout(timer)
  timer = setTimeout(() => opened.value === 'hover' && close(), 200)
}

const isBeside = (target: EventTarget | null) => !menu.value!.contains(target as Node | null)

const closeBeside = (event: PointerEvent) => isBeside(event.target) && close()
const closeWithEsc = (event: KeyboardEvent) => event.key === 'Escape' && close()

onMounted(() => {
  document.addEventListener('pointerdown', closeBeside)
  document.addEventListener('keydown', closeWithEsc)
})
onUnmounted(() => {
  clearTimeout(timer)
  document.removeEventListener('pointerdown', closeBeside)
  document.removeEventListener('keydown', closeWithEsc)
})
</script>

<template>
  <div
    ref="menu"
    class="menu"
    @pointerenter="enter"
    @pointerleave="leave"
    @focusout="$event.relatedTarget && isBeside($event.relatedTarget) && close()"
  >
    <IconButton
      label="Your profile"
      class="profile"
      :aria-expanded="Boolean(opened)"
      @click="opened = opened === 'click' ? undefined : 'click'"
    >
      {{ letter }}
    </IconButton>
    <div v-if="opened" class="dropdown">
      <ul @click="close">
        <li>
          <button type="button" @click="logOut">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M9.5 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3.5M10 12h10.500m-4-4 4 4-4 4" />
            </svg>
            Log out
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.menu {
  position: relative;
}

.profile {
  background: var(--color-surface-hover);
  font-size: 1.25rem;
  font-weight: 700;
}

/* Starts right at the button, so that the mouse does not leave the menu on its way to the list. */
.dropdown {
  position: absolute;
  z-index: 1;
  top: 100%;
  right: 0;
  padding-top: 8px;
}

ul {
  width: 220px;
  margin: 0;
  padding: 8px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  box-shadow: 0 16px 40px color-mix(in srgb, var(--color-shadow) 60%, transparent);
  list-style: none;
}

li button {
  display: flex;
  width: 100%;
  min-height: 48px;
  align-items: center;
  padding: 0 14px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--color-text);
  cursor: pointer;
  font-weight: 600;
  gap: 14px;
  text-align: left;
  transition: background-color 0.15s;
}

li button:active,
li button:focus-visible {
  background: var(--color-surface-hover);
}

@media (hover: hover) {
  li button:hover {
    background: var(--color-surface-hover);
  }
}

svg {
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

@media (prefers-reduced-motion: no-preference) {
  ul {
    animation: appear 0.15s ease-out;
  }
}

@media (prefers-reduced-motion: reduce) {
  li button {
    transition: none;
  }
}

@keyframes appear {
  from {
    opacity: 0;
    translate: 0 -4px;
  }
}
</style>
