<script setup lang="ts">
// The "i" beside the title of the quote offs. It explains the game, on a computer as soon as the mouse is on it.
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, useTemplateRef } from 'vue'
import { daysToPlay, quotesPerRound, quotesPerShelf, secondsPerQuote } from '../../../shared/quoteOffs.ts'
import BesideTitle from './BesideTitle.vue'

const panelId = useId()
const button = useTemplateRef('button')
const panel = useTemplateRef('panel')

const isOpen = ref(false)
/** Opened with a click, so it stays when the mouse goes somewhere else. */
let isPinned = false

/** Below the icon, and never outside of the screen. */
const place = shallowRef<Record<string, string>>()
function findPlace() {
  const { left, bottom } = button.value!.getBoundingClientRect()
  const room = document.documentElement.clientWidth - 16 - panel.value!.offsetWidth
  place.value = {
    left: `${Math.max(16, Math.min(left - 24, room))}px`,
    top: `${bottom}px`,
    maxHeight: `${window.innerHeight - bottom - 16}px`,
  }
}

async function open() {
  if (isOpen.value) return
  // The browser shows a popover above everything else, so the overlay doesn't cut it off.
  panel.value!.showPopover()
  await nextTick()
  if (isOpen.value) findPlace()
}
function close() {
  if (isOpen.value) panel.value!.hidePopover()
}

function toggle() {
  if (isOpen.value && isPinned) return close()
  isPinned = true
  void open()
}

// ---- The mouse ----

let leaving: ReturnType<typeof setTimeout> | undefined
function enter({ pointerType }: PointerEvent) {
  clearTimeout(leaving)
  if (pointerType !== 'mouse' || isOpen.value) return
  isPinned = false
  void open()
}
/** Leaves some time to get from the icon to the text. */
function leave() {
  clearTimeout(leaving)
  leaving = setTimeout(() => isPinned || close(), 200)
}

// ---- Closing ----

/** With the tab key, the focus must not go to something that is covered. */
function leaveFocus({ currentTarget, relatedTarget }: FocusEvent) {
  if (relatedTarget && !(currentTarget as Element).contains(relatedTarget as Node)) close()
}

/** Esc closes only this, and not the overlay too. */
function closeWithEsc(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !isOpen.value) return
  event.preventDefault()
  event.stopPropagation()
  close()
}

// The browser closes it with a click elsewhere. If that is beside the overlay, the overlay stays open.
let isClosing = false
const press = () => void (isClosing = isOpen.value)
function skipClick(event: MouseEvent) {
  if (isClosing && event.target instanceof HTMLDialogElement) event.stopPropagation()
  isClosing = false
}

onMounted(() => {
  window.addEventListener('keydown', closeWithEsc, true)
  window.addEventListener('pointerdown', press, true)
  window.addEventListener('click', skipClick, true)
  window.addEventListener('resize', findPlace)
})
onBeforeUnmount(() => {
  clearTimeout(leaving)
  window.removeEventListener('keydown', closeWithEsc, true)
  window.removeEventListener('pointerdown', press, true)
  window.removeEventListener('click', skipClick, true)
  window.removeEventListener('resize', findPlace)
})
</script>

<template>
  <BesideTitle>
    <div class="info" @pointerenter="enter" @pointerleave="leave" @focusout="leaveFocus">
      <!-- With "popovertarget", the browser knows that a click on the icon is not one elsewhere. -->
      <button
        ref="button"
        type="button"
        aria-label="How it works"
        :aria-expanded="isOpen"
        :popovertarget="panelId"
        @click.prevent="toggle"
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" />
          <path d="M12 11.25v5.25M12 7.5h.01" />
        </svg>
      </button>
      <div
        :id="panelId"
        ref="panel"
        class="panel"
        popover="auto"
        role="group"
        aria-label="How it works"
        :style="place"
        @beforetoggle="isOpen = ($event as ToggleEvent).newState === 'open'"
      >
        <ul>
          <li>You both get <b>the same {{ quotesPerRound }} quotes</b>, {{ quotesPerShelf }} from each shelf.</li>
          <li><b>Choose the right book</b> for each quote from the list.</li>
          <li>You have <b>{{ secondsPerQuote }} seconds</b> per quote. The time goes on if you close the game.</li>
          <li>You can <b>take a break</b> between two quotes.</li>
          <li>Whoever challenges <b>plays first</b>. The friend is invited after that.</li>
          <li>Whoever accepts has <b>{{ daysToPlay }} day{{ daysToPlay === 1 ? '' : 's' }} to play</b>.</li>
          <li><b>More right answers</b> win.</li>
        </ul>
      </div>
    </div>
  </BesideTitle>
</template>

<style scoped>
/* The button is bigger than its icon, for fingers. It takes the space from what is around it. */
.info {
  margin: 0 -11px;
}

button {
  display: grid;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
  color: var(--color-text-muted);
  cursor: pointer;
  place-items: center;
}

button[aria-expanded='true'] {
  color: var(--color-text);
}

button:focus-visible {
  outline-offset: -6px;
}

svg {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-width: 2;
}

path {
  stroke-width: 2.4;
}

.panel {
  width: 340px;
  max-width: calc(100vw - 32px);
  padding: 16px 18px;
  border: 1px solid color-mix(in srgb, var(--color-border) 45%, transparent);
  border-radius: 12px;
  margin: 0;
  background: var(--color-surface-raised);
  box-shadow: 0 16px 40px color-mix(in srgb, var(--color-shadow) 60%, transparent);
  color: var(--color-text-muted);
  font-size: 0.9375rem;
  inset: auto;
  line-height: 1.4;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-color: var(--color-border) transparent;
  scrollbar-width: thin;
}

ul {
  display: grid;
  margin: 0;
  padding: 0 0 0 18px;
  gap: 8px;
}

li::marker {
  color: var(--color-accent);
}

b {
  color: var(--color-text);
  font-weight: 700;
}

@media (hover: hover) {
  button:hover {
    color: var(--color-text);
  }
}

@media (prefers-reduced-motion: no-preference) {
  .panel:popover-open {
    animation: appear 0.15s ease-out;
  }
}

@keyframes appear {
  from {
    opacity: 0;
    translate: 0 -4px;
  }
}
</style>
