import { nextTick, shallowRef, type Ref } from 'vue'

/** For a list whose rows can go away one by one: the focus goes on in the row that takes the place. */
export function useRemoving<Row>(rows: Ref<Row[]>) {
  const list = shallowRef<HTMLElement | null>(null)
  /** Gets the focus when no row is left. */
  const end = shallowRef<HTMLElement | null>(null)

  let removedAt = -Infinity
  /**
   * The next row moves to where the mouse still is. The second click of a double click would be meant for
   * the row that is gone. Clicks of the keyboard have no detail.
   */
  function skipDoubleClick(event: MouseEvent) {
    if (!event.detail || performance.now() - removedAt > 500) return
    event.stopPropagation()
    event.preventDefault()
  }

  async function remove(row: Row) {
    removedAt = performance.now()
    const hadFocus = list.value?.contains(document.activeElement)
    const index = rows.value.indexOf(row)
    rows.value = rows.value.filter((other) => other !== row)
    if (!hadFocus) return
    await nextTick()
    const next = list.value?.children[Math.min(index, rows.value.length - 1)]
    ;((next as HTMLElement | undefined) ?? end.value)?.focus()
  }

  return { list, end, remove, skipDoubleClick }
}
