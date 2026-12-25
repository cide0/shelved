// Used only by the tests, as jsdom has no modal dialogs. This stands in for the two parts of the
// browser an overlay relies on: showModal() moves the focus in, and close() gives it back to where it
// was before.
const focusBefore = new WeakMap<HTMLDialogElement, Element | null>()

export function addDialogs(): void {
  HTMLDialogElement.prototype.showModal = function () {
    focusBefore.set(this, document.activeElement)
    this.open = true
    this.querySelector<HTMLElement>('button, input')?.focus()
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
    ;(focusBefore.get(this) as HTMLElement | null)?.focus()
  }
}
