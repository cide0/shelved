/** Whether the user wants no big movements on the screen. */
export const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Whether fingers are the only way to point at something. */
export const isPhone = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches

/** Whether it is a phone that is not held sideways. An open keyboard makes no difference, as in the styles of the shelf. */
export const isUpright = () =>
  isPhone() && window.matchMedia('(max-width: 599px), (max-width: 759px) and (min-height: 501px)').matches

/** Whether there is a camera to ask for. Without a secure address, no browser tells, so the scanner says what is wrong. */
export const canScan = () => isPhone() && (!window.isSecureContext || Boolean(navigator.mediaDevices))

/**
 * Which text scanner a tip can explain: the one of iPhones and iPads, or the one of Google’s keyboard on
 * Android. No website can ask for it or open it. An iPad may call itself a Mac, but then has touch points.
 */
export function textScanner(): 'apple' | 'android' | undefined {
  if (!isPhone()) return
  const { userAgent, maxTouchPoints } = navigator
  if (/iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes('Macintosh') && maxTouchPoints > 1)) return 'apple'
  if (userAgent.includes('Android')) return 'android'
}

/** The backend finds out what day it is there. */
export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone
