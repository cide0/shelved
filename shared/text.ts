// Texts that a user has typed in.

/** For a text with several lines. Takes away everything that nobody can see, but keeps the line breaks. */
export const cleanLines = (text: string): string =>
  text
    .replace(/\r\n?/g, '\n')
    .replace(/[^\P{Cc}\n]/gu, '')
    .trim()

/** Letters, numbers, punctuation and symbols can be seen, but for example no zero-width spaces. */
export const isVisible = (text: string): boolean => /[\p{L}\p{N}\p{P}\p{S}]/u.test(text)
