// The design that a user is working on. It stays in this browser until the cover is made, for each user separately.
import { readDesign, type Design } from '../../../shared/designs.ts'

const keyOf = (user: number) => `shelved-cover-${user}`

export function loadDraft(user: number): Design | undefined {
  try {
    return readDesign(JSON.parse(localStorage.getItem(keyOf(user)) ?? 'null'))
  } catch {
    // There is none that can be read.
  }
}

export function saveDraft(user: number, design: Design): void {
  try {
    localStorage.setItem(keyOf(user), JSON.stringify(design))
  } catch {
    // The browser saves nothing. The design is then only there until the page is closed.
  }
}

export function forgetDraft(user: number): void {
  try {
    localStorage.removeItem(keyOf(user))
  } catch {
    // As above.
  }
}
