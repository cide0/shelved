// A logged-in user, as the backend sends it to the user's own browser.
export interface User {
  id: number
  username: string
  isAdmin: boolean
}

// What is wrong in a sent form: a short text for each field, shown in red below it.
// "form" is for problems that belong to no single field.
export interface FormErrors {
  username?: string
  password?: string
  captcha?: string
  form?: string
}
