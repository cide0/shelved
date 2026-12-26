import { ref, watch } from 'vue'

/** The address of a cover as soon as it is loaded. Until then, or if that fails, nothing waits for it. */
export function useLoadedPicture(url: () => string | null) {
  const loaded = ref<string>()
  watch(
    url,
    (address) => {
      loaded.value = undefined
      if (!address) return
      const image = new Image()
      image.onload = () => url() === address && (loaded.value = address)
      image.src = address
    },
    { immediate: true },
  )
  return loaded
}
