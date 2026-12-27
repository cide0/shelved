// Finds books on the shelf by their title and author, and friends by their name.
import type { Book } from '../../shared/books.ts'

/** Without accents, and with something else for punctuation, so that nobody has to type them. */
const plain = (text: string, punctuation: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[\p{P}\p{Sk}]/gu, punctuation)
    .replaceAll('ß', 'ss')

const joined = (text: string) => plain(text, '')
const split = (text: string) => plain(text, ' ').split(/\s+/).filter(Boolean).join(' ')

/** A word as it was typed in, both ways: "J.R.R." as "jrr" and as "j r r". */
export interface Word {
  joined: string
  split: string
}

export const wordsOf = (text: string): Word[] =>
  text
    .split(/\s+/)
    .map((word) => ({ joined: joined(word), split: split(word) }))
    .filter((word) => word.joined)

/** Whether each word is somewhere in the title or the author. */
export const matches = ({ title, author }: Book, words: Word[]) => textMatches(`${title} ${author}`, words)

/** Whether each word is somewhere in the text. "Müller" is also found as "Mueller". */
export function textMatches(text: string, words: Word[]): boolean {
  const spelledOut = text.normalize('NFD').replace(/([aou])\u0308/gi, '$1e')
  const spellings = [text, spelledOut].map((one) => ({ joined: joined(one), split: split(one) }))
  return words.every((word) =>
    spellings.some((one) => one.joined.includes(word.joined) || one.split.includes(word.split)),
  )
}
