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

/**
 * For a list whose rows can go away one by one: the focus goes on in the row that takes the place. All rows are in the
 * list, also those that a search hides, which are not in `shown`.
 */
export function useRemoving<Row>(rows: Ref<Row[]>, shown: Readonly<Ref<Row[]>> = rows) {
  const list = shallowRef<HTMLElement | null>(null)
  /** Gets the focus when no row is left to see. */
  const end = shallowRef<HTMLElement | null>(null)

  // The next row moves to the place of the one that is gone.
  const { justChanged, skipDoubleClick } = useDoubleClicks()

  async function remove(row: Row) {
    justChanged()
    const hadFocus = list.value?.contains(document.activeElement)
    const index = shown.value.indexOf(row)
    rows.value = rows.value.filter((other) => other !== row)
    if (!hadFocus) return
    await nextTick()
    const next = shown.value[Math.min(index, shown.value.length - 1)]
    const element = next && list.value?.children[rows.value.indexOf(next)]
    ;((element as HTMLElement | undefined) ?? end.value)?.focus()
  }

  return { list, end, remove, justChanged, skipDoubleClick }
}
