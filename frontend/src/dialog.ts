import { onBeforeUnmount, onMounted, ref, type ShallowRef } from 'vue'

/** How many overlays are open. */
export const openWindows = ref(0)

/**
 * Opens the dialog of an overlay together with its component, and calls `close` when the user wants to close it. The
 * dialog fills the screen and needs the events that this returns.
 *
 * The browser keeps the focus out of the page behind a modal dialog, sends Esc only to the topmost one, and gives the
 * focus back to the button that opened it as soon as close() is called.
 *
 * With `isKept`, a click beside the dialog does nothing.
 */
export function useDialog(dialog: Readonly<ShallowRef<HTMLDialogElement | null>>, close: () => void, isKept = () => false) {
  onMounted(() => {
    // style.css uses the width of the scroll bar, which the first open overlay hides.
    const page = document.documentElement
    if (!document.querySelector('dialog[open]')) {
      page.style.setProperty('--scrollbar-width', `${window.innerWidth - page.clientWidth}px`)
    }
    dialog.value!.showModal()
    openWindows.value++
  })
  onBeforeUnmount(() => {
    dialog.value!.close()
    openWindows.value--
  })

  // The dialog itself is only hit beside the panel. A click counts when it starts and ends there, and not when text
  // was selected with the mouse and let go outside.
  let pressedBeside = false
  // A cancelled file selection inside sends a "cancel" event too.
  const isOwn = (event: Event) => event.target === dialog.value

  return {
    cancel(event: Event) {
      if (!isOwn(event)) return
      event.preventDefault()
      close()
    },
    close: (event: Event) => isOwn(event) && close(),
    mousedown: (event: Event) => void (pressedBeside = isOwn(event)),
    mouseup: (event: Event) => void (pressedBeside &&= isOwn(event)),
    click(event: MouseEvent) {
      if (!isOwn(event)) return
      // The second click of a double click may be meant for the button that opened the overlay.
      if (pressedBeside && event.detail < 2 && !isKept()) close()
      pressedBeside = false
    },
  }
}
