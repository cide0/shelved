import type { TextPiece } from '../../../shared/books.ts'

export const lengthOf = (pieces: TextPiece[]): number => pieces.reduce((sum, { text }) => sum + text.length, 0)

/** Shortens a text to about this many letters. It then ends after a whole word, with "…". */
export function cutText(pieces: TextPiece[], length: number): TextPiece[] {
  if (length >= lengthOf(pieces)) return pieces
  const all = pieces.map(({ text }) => text).join('')
  let left = all.slice(0, length).replace(/\s\S*$/, '').replace(/[\s.,;:]+$/, '').length
  const cut: TextPiece[] = []
  for (const piece of pieces) {
    if (left <= 0) break
    cut.push({ ...piece, text: piece.text.slice(0, left) })
    left -= piece.text.length
  }
  const last = cut.pop()
  return [...cut, { ...last, text: last ? `${last.text} …` : '…' }]
}
