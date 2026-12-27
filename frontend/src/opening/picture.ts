import { ref, watch } from 'vue'

/** The address of a cover as soon as it is loaded, and whether it is still on its way. If that fails, there is none. */
export function useLoadedPicture(url: () => string | null) {
  const loaded = ref<string>()
  const loading = ref(false)
  watch(
    url,
    (address) => {
      loaded.value = undefined
      loading.value = Boolean(address)
      if (!address) return
      const image = new Image()
      const end = (picture?: string) => {
        if (url() !== address) return
        loaded.value = picture
        loading.value = false
      }
      image.onload = () => end(address)
      image.onerror = () => end()
      image.src = address
    },
    { immediate: true },
  )
  return { loaded, loading }
}
