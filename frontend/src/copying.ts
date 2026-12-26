/** Copies the text of a field. If the browser refuses it, the text is selected, so that the user can do it. */
export async function copyFrom(input: HTMLInputElement): Promise<'yes' | 'refused'> {
  try {
    await navigator.clipboard.writeText(input.value)
    return 'yes'
  } catch {
    // Not allowed, or the app is not opened over https.
    input.focus()
    input.select()
    return 'refused'
  }
}
