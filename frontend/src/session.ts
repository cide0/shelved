import { ref } from 'vue'
import { maxPictureSize, pictureTooLarge, type FormErrors, type User } from '../../shared/accounts.ts'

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

/**
 * Sends what the user entered. The backend answers with the user as they are from then on, or with
 * nothing when the account is gone. Returns what is wrong, or nothing when it worked.
 */
async function send(path: string, options: RequestInit): Promise<FormErrors | undefined> {
  try {
    const response = await api(path, options)
    const answer = response.status === 204 ? null : await response.json()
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

const json = (method: string, fields: object): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(fields),
})

/** Sends the login or sign-up form. */
export const logIn = (path: string, fields: object) => send(path, json('POST', fields))

export const saveSettings = (path: string, fields: object) => send(path, json('PUT', fields))

export async function savePicture(file: File): Promise<FormErrors | undefined> {
  if (file.size > maxPictureSize) return { picture: pictureTooLarge }
  return send('/me/picture', {
    method: 'PUT',
    // The backend finds out itself what is in the file.
    headers: { 'Content-Type': 'application/octet-stream' },
    body: file,
    // A large photo takes a while with a slow connection.
    signal: AbortSignal.timeout(120_000),
  })
}

export const deleteAccount = () => send('/me', { method: 'DELETE' })

export async function logOut(): Promise<void> {
  const response = await api('/logout', { method: 'POST' })
  if (response.ok) user.value = null
}
