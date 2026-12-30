import { ref, shallowRef, watch, type Ref } from 'vue'

/** During a search, the list below keeps its height, so that the search field does not move while typing. */
export function useKeptHeight(search: Readonly<Ref<string>>) {
  const below = shallowRef<HTMLElement | null>(null)
  const height = ref<string>()
  watch(search, (now, before) => {
    if (!now) height.value = undefined
    else if (!before) height.value = `${below.value!.offsetHeight}px`
  })
  return { below, height }
}
