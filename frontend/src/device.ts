/** Whether the user wants no big movements on the screen. */
export const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Whether fingers are the only way to point at something. */
export const isPhone = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches

/** Whether there is a camera to ask for. Without a secure address, no browser tells, so the scanner says what is wrong. */
export const canScan = () => isPhone() && (!window.isSecureContext || Boolean(navigator.mediaDevices))
