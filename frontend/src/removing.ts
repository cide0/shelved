import { nextTick, shallowRef, type Ref } from 'vue'

/**
 * After something has changed, something else is where the mouse still is. The second click of a double click would
 * be meant for what is gone. Clicks of the keyboard have no detail.
 */
export function useDoubleClicks() {
  let changedAt = -Infinity
  return {
    justChanged: () => void (changedAt = performance.now()),
    skipDoubleClick(event: MouseEvent) {
      if (!event.detail || performance.now() - changedAt > 500) return
      event.stopPropagation()
      event.preventDefault()
    },
  }
}

/** For a list whose rows can go away one by one: the focus goes on in the row that takes the place. */
export function useRemoving<Row>(rows: Ref<Row[]>) {
  const list = shallowRef<HTMLElement | null>(null)
  /** Gets the focus when no row is left. */
  const end = shallowRef<HTMLElement | null>(null)

  // The next row moves to the place of the one that is gone.
  const { justChanged, skipDoubleClick } = useDoubleClicks()

  async function remove(row: Row) {
    justChanged()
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
