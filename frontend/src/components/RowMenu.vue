<script setup lang="ts">
// The menu that belongs to a row of a list, opened by its DotsButton. On computers, it is next to the dots, and on
// phones it comes from the bottom of the screen. Its entries are in the slot, see MenuEntry.
import { onBeforeUnmount, onMounted, ref, shallowRef, useId, useTemplateRef } from 'vue'
import { useDialog } from '../dialog.ts'
import IconButton from './IconButton.vue'

const { anchor } = defineProps<{
  /** What the row is about. On computers, only screen readers need it. */
  title: string
  /** The dots. */
  anchor?: HTMLElement | null
}>()
const emit = defineEmits<{ close: [] }>()

const dialog = useTemplateRef('dialog')
const panel = useTemplateRef('panel')
const content = useTemplateRef('content')
const titleId = useId()
const events = useDialog(dialog, () => emit('close'))

const isSheet = ref(false)
const place = shallowRef<Record<string, string>>()

/** Below the dots, or above them if there is not enough room. */
function findPlace() {
  isSheet.value = !anchor || window.matchMedia('(max-width: 759px), (max-height: 500px)').matches
  if (isSheet.value) return void (place.value = undefined)
  const { top, bottom, right } = anchor!.getBoundingClientRect()
  const roomBelow = window.innerHeight - bottom
  const isBelow = roomBelow >= panel.value!.scrollHeight + 20 || roomBelow >= top
  place.value = {
    right: `${window.innerWidth - right}px`,
    maxHeight: `${(isBelow ? roomBelow : top) - 20}px`,
    ...(isBelow ? { top: `${bottom + 4}px` } : { bottom: `${window.innerHeight - top + 4}px` }),
  }
}

onMounted(() => {
  findPlace()
  // The sheet starts with its title, which has the focus already.
  if (!isSheet.value) content.value!.querySelector('button')?.focus()
  window.addEventListener('resize', findPlace)
})
onBeforeUnmount(() => window.removeEventListener('resize', findPlace))
</script>

<template>
  <dialog ref="dialog" :class="{ sheet: isSheet }" :aria-labelledby="titleId" v-on="events">
    <div ref="panel" class="panel" :style="place">
      <header :class="{ hidden: !isSheet }">
        <h2 :id="titleId" tabindex="-1">{{ title }}</h2>
        <IconButton v-if="isSheet" label="Close" @click="emit('close')">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" />
          </svg>
        </IconButton>
      </header>
      <div ref="content"><slot /></div>
    </div>
  </dialog>
</template>

<style scoped>
dialog {
  width: 100%;
  max-width: none;
  height: 100%;
  max-height: none;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
}

dialog::backdrop {
  background: none;
}

.panel {
  position: absolute;
  width: 300px;
  padding: 8px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  box-shadow: 0 16px 40px color-mix(in srgb, var(--color-shadow) 60%, transparent);
  overflow-y: auto;
  overscroll-behavior: contain;
}

.sheet::backdrop {
  backdrop-filter: brightness(32%);
}

.sheet .panel {
  right: 0;
  bottom: 0;
  left: 0;
  width: 100%;
  max-width: 520px;
  max-height: calc(100% - 16px);
  margin: 0 auto;
  padding: 12px 12px calc(12px + env(safe-area-inset-bottom));
  border-radius: 16px 16px 0 0;
}

header:not(.hidden) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
  padding-left: 14px;
  gap: 16px;
}

h2 {
  display: -webkit-box;
  overflow: hidden;
  min-width: 0;
  margin: 0;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  font-size: 1.125rem;
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1.25;
  outline: none;
  overflow-wrap: anywhere;
}

@media (prefers-reduced-motion: no-preference) {
  .panel {
    animation: appear 0.15s ease-out;
  }

  .sheet .panel {
    animation: rise 0.22s cubic-bezier(0.2, 0.8, 0.2, 1);
  }

  .sheet::backdrop {
    animation: fade 0.22s ease-out;
  }
}

@keyframes appear {
  from {
    opacity: 0;
    translate: 0 -4px;
  }
}

@keyframes rise {
  from {
    translate: 0 100%;
  }
}

@keyframes fade {
  from {
    opacity: 0;
  }
}
</style>
