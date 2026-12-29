// Finds the summary and the preview of a book at Google Books, for the book when it is taken off the shelf.
import type { AtGoogle, BookDetails, TextPiece } from '../../shared/books.ts'
import { ask, isGoogleId } from './google.ts'
import { searchWords, wordsOf } from './library.ts'
import { createMemory } from './memory.ts'
import { readSummary } from './summary.ts'

type Wanted = Pick<BookDetails, 'title' | 'author' | 'isbn' | 'googleId'>

// Only in the memory, as Google forbids permanent copies.
const known = createMemory<Promise<AtGoogle>>({ minutes: 6 * 60, max: 500 })

/** Everything that Google does not have, or does not answer, is null. */
export function findAtGoogle({ title, author, isbn, googleId }: Wanted): Promise<AtGoogle> {
  const book = { title, author, isbn, googleId }
  const key = JSON.stringify(book)
  const before = known.get(key)
  if (before) return before
  const search = searchEditions(book, () => known.delete(key))
  known.set(key, search)
  return search
}

async function searchEditions(book: Wanted, failed: () => void): Promise<AtGoogle> {
  const found: AtGoogle = { summary: null, summaryId: null, previewId: null }
  const isComplete = () => found.summary && found.previewId
  /** Fills in what is still missing. */
  function use({ id, summary, hasPreview }: Edition) {
    if (!found.summary && summary) Object.assign(found, { summary, summaryId: id })
    if (hasPreview) found.previewId ??= id
  }

  try {
    const exact = await findExact(book)
    if (exact) use(exact)
    if (isComplete()) return found

    const others = (await findOthers(book, exact?.language)).filter(({ id }) => id !== exact?.id)
    others.forEach(use)
    // A search often leaves out the summary. The edition with the preview is the most likely one to have it.
    const likely = others.find(({ id }) => id === found.previewId) ?? others[0]
    if (!found.summary && likely) {
      const edition = await loadEdition(likely.id)
      if (edition) use(edition)
    }
  } catch (error) {
    console.error(`Google Books could not be asked about a book: ${(error as Error).message}`)
    // Another try may work later.
    failed()
  }
  return found
}

interface Edition {
  id: string
  title: string
  subtitle: string
  authors: string[]
  isbns: string[]
  language?: string
  summary: TextPiece[] | null
  hasPreview: boolean
}

const fields =
  'id,volumeInfo(title,subtitle,authors,industryIdentifiers,language,description),accessInfo(embeddable,viewability)'

const list = (value: unknown): any[] => (Array.isArray(value) ? value : [])
const text = (value: unknown): string => (typeof value === 'string' ? value : '')

/** The answer comes from outside, so nothing in it is taken for granted. */
function readEdition(volume: any): Edition[] {
  if (!isGoogleId(volume?.id)) return []
  const { volumeInfo: info, accessInfo: access } = volume
  const language = text(info?.language).slice(0, 2)
  return [
    {
      id: volume.id,
      title: text(info?.title),
      subtitle: text(info?.subtitle),
      authors: list(info?.authors).map(text).filter(Boolean),
      isbns: list(info?.industryIdentifiers).map((entry) => text(entry?.identifier)),
      // "un" is unknown.
      language: /^(?!un)[a-z]{2}$/.test(language) ? language : undefined,
      summary: readSummary(info?.description),
      hasPreview: access?.embeddable === true && ['PARTIAL', 'ALL_PAGES'].includes(access.viewability),
    },
  ]
}

async function loadEdition(id: string): Promise<Edition | undefined> {
  try {
    return readEdition(await ask(`/${id}`, { fields }))[0]
  } catch (error) {
    // Google no longer has it.
    if ((error as Error).cause !== 404) throw error
  }
}

async function search(q: string, more: Record<string, string> = {}): Promise<Edition[]> {
  const answer: any = await ask('', { q, printType: 'books', fields: `items(${fields})`, ...more })
  return list(answer?.items).flatMap(readEdition)
}

/** The edition that the user has. */
async function findExact({ googleId, isbn }: Wanted): Promise<Edition | undefined> {
  if (googleId) return loadEdition(googleId)
  if (!isbn) return
  const edition = (await search(`isbn:${isbn}`)).find(({ isbns }) => isbns.includes(isbn))
  if (!edition || edition.summary) return edition
  return (await loadEdition(edition.id)) ?? edition
}

/** Other editions of the same book, in the order of Google. */
async function findOthers(book: Wanted, exactLanguage?: string): Promise<Edition[]> {
  // The title without its subtitle, which Google keeps separately.
  const title = searchWords(book.title.split(/:\s/)[0]!).join(' ')
  const lastName = searchWords(book.author.split(',')[0]!).at(-1)
  if (!title || !lastName) return []
  const language = exactLanguage ?? languageOf(book.isbn)
  const editions = await search(`intitle:"${title}" inauthor:${lastName}`, {
    maxResults: '40',
    ...(language && { langRestrict: language }),
  })
  const same = editions.filter((edition) => isSameBook(book, edition))
  // Without any sign of the language, most editions with exactly this title are probably in it.
  const count = (language?: string) => (language ? same.filter((edition) => edition.language === language).length : 0)
  const wanted = language ?? same.map((edition) => edition.language).sort((a, b) => count(b) - count(a))[0]
  const rank = (edition: Edition) => (edition.language === wanted ? 0 : 1)
  return same.sort((a, b) => rank(a) - rank(b))
}

/** The beginning of an ISBN tells in which languages a publisher works. */
const languageOf = (isbn: string | null): string | undefined =>
  isbn?.startsWith('9783') ? 'de' : /^978[01]/.test(isbn ?? '') ? 'en' : undefined

// Says only what kind of book it is, as in "Momo: Roman", "Dune - A Novel" or "Emma (Roman)".
const kind =
  '(?:(?:an?|the|eine?|der|die|das) )?(?:(?:historischer|historical) )?' +
  '(?:roman|novel|kriminalroman|jugendroman|jugendbuch|kinderbuch|krimi|thriller|psychothriller|novelle|novella|erzählung(?:en)?|stories)'
const kindAtEnd = new RegExp(`(?:\\s*[:.,]|\\s+[-–—])\\s*${kind}\\.?\\s*$|\\s*\\(${kind}\\)\\s*$`, 'iu')

export const withoutKind = (title: string) => title.replace(kindAtEnd, '')
/** In a form that is the same for all ways to write it. */
export const plainTitle = (title: string) => wordsOf(withoutKind(title)).join(' ')

// Books about the book, and versions that are not the book itself.
const otherBook =
  /lekt[üu]re|erl[äa]uterung|interpretation|analyse|analysis|zusammenfassung|summary|study|guide|companion|workbook|arbeits(?:heft|buch|blätter)|unterricht|material(?:ien)?\b|kommentar|schülerhilfe|abitur|cliffsnotes|sparknotes|leseprobe|excerpt|sampler|comic|graphic novel|hörspiel|hörbuch|drehbuch|screenplay|notizbuch|notebook|journal|kalender|calendar/gi
const onlyVolume = /^\W*(?:band|bd|teil|volume|vol|part)\b\W*\w+\W*$/i

/**
 * Whether an edition is the same book: exactly the same title, apart from case, accents and punctuation, and
 * the same author. When in doubt, it is not.
 */
export function isSameBook(book: Pick<Wanted, 'title' | 'author'>, edition: Pick<Edition, 'title' | 'subtitle' | 'authors'>) {
  const { title, subtitle, authors } = edition
  const full = subtitle ? `${title}: ${subtitle}` : title
  const own = book.title.toLowerCase()
  if (full.toLowerCase().match(otherBook)?.some((word) => !own.includes(word))) return false
  const wanted = plainTitle(book.title)
  if (!wanted) return false
  const isSameTitle = plainTitle(full) === wanted || (plainTitle(title) === wanted && !onlyVolume.test(subtitle))
  return isSameTitle && haveSameAuthor(book.author.split(','), authors)
}

type Written = Pick<BookDetails, 'title' | 'author'>

/** The same for two books in the app, in both directions. They have no subtitle of their own. */
export function areSameBook(one: Written, other: Written): boolean {
  const title = plainTitle(one.title)
  return title !== '' && title === plainTitle(other.title) && haveSameAuthor(one.author.split(','), other.author.split(','))
}

/** The first author of a study guide is another one. Translators come after the author. */
const haveSameAuthor = (names: string[], others: string[]): boolean =>
  names.some((name) => isSamePerson(name, others[0])) && others.some((name) => isSamePerson(names[0], name))

/** "J. K. Rowling" is also "Joanne K. Rowling", but only a last name is not enough. */
function isSamePerson(one = '', other = ''): boolean {
  const [a, b] = [wordsOf(one), wordsOf(other)]
  if (a.length === 0 || a.at(-1) !== b.at(-1)) return false
  if (a.length === 1 || b.length === 1) return a.length === b.length
  const [first, second] = [a[0]!, b[0]!]
  return first === second || (first.length === 1 && second.startsWith(first)) || (second.length === 1 && first.startsWith(second))
}
