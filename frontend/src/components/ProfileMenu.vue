<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import type { Person } from '../../../shared/friends.ts'
import { newCount, useNewCount } from '../notifications.ts'
import { logOut, user } from '../session.ts'
import AdminOverlay from './AdminOverlay.vue'
import CountBadge from './CountBadge.vue'
import FriendsOverlay from './FriendsOverlay.vue'
import GiftIcon from './GiftIcon.vue'
import IconButton from './IconButton.vue'
import NotificationsOverlay from './NotificationsOverlay.vue'
import QuoteOffsOverlay from './QuoteOffsOverlay.vue'
import SettingsOverlay from './SettingsOverlay.vue'
import TasksOverlay from './TasksOverlay.vue'
import UserPicture from './UserPicture.vue'

/** The page opens the wishlist itself, as it also does so after a new book, and shows a book that leaves it. */
const emit = defineEmits<{ wishlist: [] }>()

const menu = useTemplateRef('menu')
// Opened by the mouse, it closes when the mouse leaves. After a click, it stays open.
const opened = ref<'hover' | 'click'>()

// The entry of the menu that is open as an overlay.
const overlay = ref<'settings' | 'friends' | 'notifications' | 'tasks' | 'quoteOffs' | 'admin'>()
/** The quote off that the user has opened from their notifications. */
const round = ref<{ id: number; friend: Person | null }>()

useNewCount()
const label = computed(() => {
  if (newCount.value === 0) return 'Your profile'
  return `Your profile, ${newCount.value} new notification${newCount.value === 1 ? '' : 's'}`
})

function close() {
  // The focus does not get lost together with the entries.
  if (menu.value!.querySelector('ul')?.contains(document.activeElement)) {
    menu.value!.querySelector('button')!.focus()
  }
  opened.value = undefined
}

function openOverlay(name: typeof overlay.value) {
  // First, as the overlay later gives the focus back to where it is now.
  close()
  round.value = undefined
  overlay.value = name
}

function openRound(opened: typeof round.value) {
  round.value = opened
  overlay.value = 'quoteOffs'
}

function openWishlist() {
  close()
  emit('wishlist')
}

let timer: ReturnType<typeof setTimeout> | undefined
/** Where the mouse was last moved to. */
let mouse: { x: number; y: number } | undefined
const follow = ({ clientX: x, clientY: y }: PointerEvent) => (mouse = { x, y })

function enter(event: PointerEvent) {
  if (event.pointerType === 'touch') return
  clearTimeout(timer)
  // The mouse has not moved here. Something above the menu was closed, such as a book with its X.
  if (event.clientX === mouse?.x && event.clientY === mouse.y) return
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
  document.addEventListener('pointermove', follow)
  document.addEventListener('pointerdown', closeBeside)
  document.addEventListener('keydown', closeWithEsc)
})
onUnmounted(() => {
  clearTimeout(timer)
  document.removeEventListener('pointermove', follow)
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
      :label="label"
      :aria-expanded="Boolean(opened)"
      @click="opened = opened === 'click' ? undefined : 'click'"
    >
      <UserPicture v-if="user" :user="user" :size="48" />
      <CountBadge v-if="newCount" class="corner" :count="newCount" />
    </IconButton>
    <div v-if="opened" class="dropdown">
      <ul @click="close">
        <li>
          <button type="button" @click="openOverlay('tasks')">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path
                d="M8.5 4.5H6.5a2 2 0 0 0-2 2v12.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V6.5a2 2 0 0 0-2-2h-2M9.5 2.5h5a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1ZM8.5 13.5l2.5 2.5 4.5-5"
              />
            </svg>
            Tasks
          </button>
        </li>
        <li>
          <button type="button" @click="openOverlay('quoteOffs')">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path
                d="M5.05 6h3.9a1.3 1.3 0 0 1 1.3 1.3v5.2L7.8 18H4.8l2-5.2H5.05a1.3 1.3 0 0 1-1.3-1.3V7.3A1.3 1.3 0 0 1 5.05 6ZM15.05 6h3.9a1.3 1.3 0 0 1 1.3 1.3v5.2L17.8 18H14.8l2-5.2H15.05a1.3 1.3 0 0 1-1.3-1.3V7.3A1.3 1.3 0 0 1 15.05 6Z"
              />
            </svg>
            Quote Offs
          </button>
        </li>
        <li>
          <button type="button" @click="openWishlist"><GiftIcon />Wishlist</button>
        </li>
        <li>
          <button type="button" @click="openOverlay('friends')">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <circle cx="9" cy="7.8" r="3.6" />
              <path d="M2.3 20a6.7 6 0 0 1 13.4 0M15.6 4.4a3.6 3.6 0 0 1 0 6.8M17.4 14.5a6.4 6.4 0 0 1 4.3 5.5" />
            </svg>
            Friends
          </button>
        </li>
        <li>
          <button type="button" @click="openOverlay('notifications')">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path
                d="M3.5 17h17c-1.8-1.8-2.3-3.8-2.3-7.5a6.2 6.2 0 0 0-12.4 0C5.8 13.2 5.3 15.2 3.5 17ZM10 20.5q2 1.5 4 0"
              />
            </svg>
            Notifications
            <CountBadge v-if="newCount" :count="newCount" />
          </button>
        </li>
        <li v-if="user?.isAdmin">
          <button type="button" @click="openOverlay('admin')">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M12 3l7.75 3v6c0 4.5-3 7.5-7.75 9-4.75-1.5-7.75-4.5-7.75-9V6z" />
            </svg>
            Admin
          </button>
        </li>
        <li>
          <button type="button" @click="openOverlay('settings')">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <circle cx="12" cy="12" r="2.8" />
              <path
                d="M10.1 4.2L10.6 1.7Q12 0.8 13.4 1.7L13.9 4.2Q14.8 5.3 16.1 5.1L18.3 3.7Q19.9 4.1 20.3 5.7L18.9 7.9Q18.7 9.2 19.8 10.1L22.3 10.6Q23.2 12 22.3 13.4L19.8 13.9Q18.7 14.8 18.9 16.1L20.3 18.3Q19.9 19.9 18.3 20.3L16.1 18.9Q14.8 18.7 13.9 19.8L13.4 22.3Q12 23.2 10.6 22.3L10.1 19.8Q9.2 18.7 7.9 18.9L5.7 20.3Q4.1 19.9 3.7 18.3L5.1 16.1Q5.3 14.8 4.2 13.9L1.7 13.4Q0.8 12 1.7 10.6L4.2 10.1Q5.3 9.2 5.1 7.9L3.7 5.7Q4.1 4.1 5.7 3.7L7.9 5.1Q9.2 5.3 10.1 4.2Z"
              />
            </svg>
            Settings
          </button>
        </li>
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
  <!-- Outside of the menu, which would open again with the mouse over the overlay. -->
  <SettingsOverlay v-if="user && overlay === 'settings'" @close="overlay = undefined" />
  <FriendsOverlay v-if="user && overlay === 'friends'" @close="overlay = undefined" />
  <NotificationsOverlay v-if="user && overlay === 'notifications'" @close="overlay = undefined" @round="openRound" />
  <TasksOverlay v-if="user && overlay === 'tasks'" @close="overlay = undefined" />
  <QuoteOffsOverlay v-if="user && overlay === 'quoteOffs'" :round="round" @close="overlay = undefined" @friends="openOverlay('friends')" />
  <AdminOverlay v-if="user && overlay === 'admin'" @close="overlay = undefined" />
</template>

<style scoped>
.menu {
  position: relative;
}

/* At the top right of the button, with a thin dark line around it. */
.corner {
  position: absolute;
  top: -3px;
  right: -3px;
  box-shadow: 0 0 0 2px var(--color-background);
}

li .badge {
  margin-left: auto;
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

/* On phones, the menu bar is at the bottom, so the list opens upwards. */
@media (max-width: 759px), (max-height: 500px) {
  .dropdown {
    --from: 4px;

    /* In front of the messages and the color panel on the shelf. */
    z-index: 3;
    top: auto;
    bottom: 100%;
    padding: 0 0 8px;
  }

  /* On phones that are held sideways, not all entries fit above the bar. */
  ul {
    max-height: calc(100dvh - 76px - env(safe-area-inset-bottom));
    overflow-y: auto;
    overscroll-behavior: contain;
  }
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
    translate: 0 var(--from, -4px);
  }
}
</style>
