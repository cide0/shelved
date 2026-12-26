// Finds books on the shelf by their title and author.
import type { Book } from '../../shared/books.ts'

/** Without accents and punctuation, so that nobody has to type them. */
const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\p{M}\p{P}\p{Sk}]/gu, '')
    .replaceAll('ß', 'ss')

export const wordsOf = (text: string): string[] => plain(text).split(/\s+/).filter(Boolean)

/** Whether each word is somewhere in the title or the author. "Müller" is also found as "Mueller". */
export function matches({ title, author }: Book, words: string[]): boolean {
  const text = `${title} ${author}`
  const spelledOut = text.normalize('NFD').replace(/([aou])\u0308/gi, '$1e')
  const searched = `${plain(text)} ${plain(spelledOut)}`
  return words.every((word) => searched.includes(word))
}
