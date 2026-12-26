<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { readIsbn } from '../../../shared/books.ts'
import { cameraBusy, describeCameraError, openCamera } from '../camera.ts'
import AppButton from './AppButton.vue'

const emit = defineEmits<{ found: [isbn: string]; type: [] }>()

const video = useTemplateRef('video')
const error = ref('')
/** Whether there have only been other barcodes for a while, such as the one with the price. */
const isWrong = ref(false)

const pause = 150
const patience = 2000
const notLoaded = 'The scanner could not be loaded. Reload the page and try again.'

let controller: AbortController | undefined
const stop = () => controller?.abort()

async function start() {
  stop()
  const { signal } = (controller = new AbortController())
  error.value = ''
  isWrong.value = false

  function fail(text: string) {
    if (signal.aborted) return
    stop()
    error.value = text
  }

  // At the same time, so that the picture is there as soon as possible.
  const loading = import('../barcodes.ts').then(({ loadReader }) => loadReader()).catch(() => fail(notLoaded))
  const stream = await openCamera(signal).catch((reason) => fail(describeCameraError(reason)))
  if (!stream || signal.aborted) return
  video.value!.srcObject = stream
  // Comes only when something else ends it, such as a call.
  stream.getVideoTracks()[0]!.addEventListener('ended', () => fail(cameraBusy))
  const read = await loading

  let wrongSince = 0
  let lastWrong = 0
  while (read && !signal.aborted) {
    const codes = await read(video.value!).catch(() => fail(notLoaded))
    if (!codes || signal.aborted) return
    // Other barcodes can contain 10 digits that look like an old ISBN.
    const isbn = codes.find((code) => code.length === 13 && readIsbn(code))
    if (isbn) {
      stop()
      return emit('found', isbn)
    }
    const now = Date.now()
    if (codes.length > 0) {
      // Not every picture is sharp enough, so a short time without any changes nothing.
      if (now - lastWrong > patience) wrongSince = now
      lastWrong = now
    }
    isWrong.value = now - lastWrong <= patience && now - wrongSince >= patience
    await new Promise((resolve) => setTimeout(resolve, pause))
  }
}

// Nobody is filmed while the page cannot be seen.
const startOrStop = () => (document.hidden ? stop() : void start())
onMounted(() => {
  document.addEventListener('visibilitychange', startOrStop)
  startOrStop()
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', startOrStop)
  stop()
})
</script>

<template>
  <div v-if="error" class="failed">
    <p role="alert">{{ error }}</p>
    <AppButton variant="outlined" @click="emit('type')">Type in the ISBN</AppButton>
  </div>
  <div v-else class="scanner">
    <div class="picture">
      <video ref="video" autoplay muted playsinline aria-hidden="true" />
      <div class="frame" />
    </div>
    <p role="status">
      {{
        isWrong
          ? 'This barcode is no ISBN. Look for the one that starts with 978 or 979.'
          : 'Hold the barcode on the back of the book inside the frame.'
      }}
    </p>
  </div>
</template>

<style scoped>
.picture {
  position: relative;
  overflow: hidden;
  border-radius: 12px;
  aspect-ratio: 31 / 28;
  background: var(--color-surface-raised);
}

video {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.frame {
  position: absolute;
  border: 3px solid var(--color-accent);
  border-radius: 14px;
  inset: 22% 6.5%;
}

p {
  margin: 0;
  color: var(--color-text-muted);
  line-height: 1.2;
}

.scanner p {
  max-width: 280px;
  margin: 28px auto 8px;
  text-align: center;
  text-wrap: balance;
}

.failed {
  display: grid;
  justify-items: start;
  gap: 20px;
}

.failed p {
  line-height: 1.4;
}

/* On a phone held sideways, everything is still visible at once. */
@media (max-height: 500px) {
  .scanner {
    display: flex;
    align-items: center;
    gap: 24px;
  }

  .picture {
    height: calc(100dvh - 144px);
    min-height: 120px;
    flex: none;
  }

  .scanner p {
    margin: 0;
    text-align: left;
  }
}
</style>
