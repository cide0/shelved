import { ref } from 'vue'
import type { FormErrors, User } from '../../shared/accounts.ts'

/** The logged-in user, null without a login, and undefined until the backend has answered. */
export const user = ref<User | null>()

/** Whether the app is still waiting for the first answer after a failed try. */
export const unreachable = ref(false)

/** All calls to the backend go through here, as a refused one leads to the login page. */
export async function api(path: string, options?: RequestInit): Promise<Response> {
  const response = await fetch(`/api${path}`, { signal: AbortSignal.timeout(10_000), ...options })
  if (response.status === 401) user.value = null
  return response
}

/** Finds out who is logged in. The backend may still be starting, so this tries again until it answers. */
export async function loadUser(): Promise<void> {
  while (user.value === undefined) {
    try {
      const response = await api('/me')
      if (response.ok) user.value = (await response.json()) as User
    } catch {
      // Tried again below.
    }
    unreachable.value = user.value === undefined
    if (unreachable.value) await new Promise((resolve) => setTimeout(resolve, 3000))
  }
}

/** Sends the login or sign-up form. Returns what is wrong, or nothing when the user is logged in. */
export async function logIn(path: string, fields: object): Promise<FormErrors | undefined> {
  try {
    const response = await api(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    })
    const answer = await response.json()
    if (response.ok) {
      user.value = answer
      return
    }
    if (answer.errors) return answer.errors
  } catch {
    // The backend cannot be reached, or something else answered.
  }
  return { form: 'Something went wrong. Try again in a moment.' }
}

export async function logOut(): Promise<void> {
  const response = await api('/logout', { method: 'POST' })
  if (response.ok) user.value = null
}
