// Used only by the tests, as jsdom has no modal dialogs. This stands in for the two parts of the
// browser an overlay relies on: showModal() moves the focus in, and close() gives it back to where it
// was before.
const focusBefore = new WeakMap<HTMLDialogElement, Element | null>()

export function addDialogs(): void {
  HTMLDialogElement.prototype.showModal = function () {
    focusBefore.set(this, document.activeElement)
    this.open = true
    const first = this.querySelector<HTMLElement>('[autofocus]') ?? this.querySelector<HTMLElement>('button, input')
    first?.focus()
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
    ;(focusBefore.get(this) as HTMLElement | null)?.focus()
  }
}

/** The same for popovers, which tell when they open and close. */
export function addPopovers(): void {
  const tell = (popover: HTMLElement, newState: string) =>
    void popover.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState }))
  HTMLElement.prototype.showPopover = function () {
    tell(this, 'open')
  }
  HTMLElement.prototype.hidePopover = function () {
    tell(this, 'closed')
  }
}
