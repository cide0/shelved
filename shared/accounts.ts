import type { BookLanguage } from './recommendations.ts'

// A user, as the backend sends it to the user's own browser and to the admin.
export interface User {
  id: number
  username: string
  isAdmin: boolean
  /** The version of the profile picture, which changes with each new one. Null without a picture. */
  picture: string | null
  /** In which language books are recommended. */
  bookLanguage: BookLanguage
}

// A new link that lets a user set a password without the old one.
export interface ResetLink {
  token: string
  /** Whether an older link worked until now. */
  replaced: boolean
}

// Also checked in the browser, before a large file is sent for nothing.
export const maxPictureSize = 20 * 1024 * 1024
export const pictureTooLarge = 'This file is too large. Use at most 20 MB.'

// What is wrong in a sent form: a short text for each field, shown in red below it.
// "form" is for problems that belong to no single field.
export interface FormErrors {
  username?: string
  password?: string
  currentPassword?: string
  newPassword?: string
  picture?: string
  captcha?: string
  link?: string
  title?: string
  author?: string
  isbn?: string
  pages?: string
  comment?: string
  owned?: string
  text?: string
  page?: string
  code?: string
  request?: string
  goal?: string
  shelf?: string
  amazon?: string
  thalia?: string
  form?: string
}
