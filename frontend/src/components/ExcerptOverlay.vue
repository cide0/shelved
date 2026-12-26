<script setup lang="ts">
// The preview pages of a book in Google's viewer. Nothing is loaded from Google before this window opens.
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import excerptPage from '../excerpt.html?raw'
import AppOverlay from './AppOverlay.vue'
import GoogleLink from './GoogleLink.vue'
import GoogleNote from './GoogleNote.vue'

const { googleId } = defineProps<{
  title: string
  /** The edition with the preview. */
  googleId: string
}>()
const emit = defineEmits<{ close: [] }>()

const state = ref<'loading' | 'ready' | 'failed'>('loading')
const page = excerptPage.replace('GOOGLE_ID', encodeURIComponent(googleId))
const frame = useTemplateRef('frame')

function listen({ source, data }: MessageEvent) {
  if (!frame.value || source !== frame.value.contentWindow) return
  if (data === 'close') emit('close')
  if (data === 'ready' || data === 'failed') state.value = data
}

// Google's program does not always say so when something is wrong.
let timer: ReturnType<typeof setTimeout>
onMounted(() => {
  window.addEventListener('message', listen)
  timer = setTimeout(() => state.value === 'loading' && (state.value = 'failed'), 20_000)
})
onBeforeUnmount(() => {
  window.removeEventListener('message', listen)
  clearTimeout(timer)
})
</script>

<template>
  <AppOverlay title="Google Preview" @close="emit('close')">
    <div class="viewer">
      <!-- Without "allow-same-origin", Google's program can neither read the page nor use the login. -->
      <iframe
        v-if="state !== 'failed'"
        ref="frame"
        :class="{ ready: state === 'ready' }"
        :srcdoc="page"
        sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
        :title="`Google Preview of ${title}`"
      />
      <p v-if="state === 'loading'" role="status">Loading…</p>
      <!-- The viewer has a logo and a link of its own. -->
      <div v-if="state === 'failed'">
        <p role="alert">The preview can’t be loaded right now. Try again later, or read it at Google Books.</p>
        <GoogleNote class="note"><GoogleLink :id="googleId" :title="title" /></GoogleNote>
      </div>
    </div>
  </AppOverlay>
</template>

<style scoped>
/* As high as the screen allows, without scrolling the window itself. */
.viewer {
  position: relative;
  display: grid;
  overflow: hidden;
  height: min(640px, 100dvh - 192px);
  border-radius: 8px;
  background: var(--color-surface-raised);
  color: var(--color-text-muted);
  place-items: center;
  text-align: center;
}

iframe {
  position: absolute;
  width: 100%;
  height: 100%;
  border: 0;
  inset: 0;
  opacity: 0;
}

.ready {
  opacity: 1;
}

p {
  margin: 0;
  padding: 0 24px 12px;
  line-height: 1.4;
}

.note {
  justify-content: center;
}

@media (max-width: 600px), (max-height: 500px) {
  .viewer {
    height: min(640px, 100dvh - 144px);
  }
}
</style>
