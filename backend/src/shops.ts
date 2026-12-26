// The links from a wishlist to the shops.
import type { BookDetails } from '../../shared/books.ts'
import { maxLink, type LinksForm } from '../../shared/wishes.ts'

/** The links that need no key and no account at the shops. The one to Thalia opens the book itself. */
export function automaticLinks({ isbn, title, author }: Pick<BookDetails, 'isbn' | 'title' | 'author'>): LinksForm {
  const text = isbn ?? `${title} ${author}`
  return {
    amazon: `https://www.amazon.de/s?${new URLSearchParams({ k: text })}`,
    thalia: isbn
      ? `https://www.thalia.de/shop/home/suchartikel/EAN${isbn}`
      : `https://www.thalia.de/suche?${new URLSearchParams({ sq: text })}`,
  }
}

/** Checks a link that friends will click too. Null stands for the automatic link, which is never saved. */
export function readLink(typed: string, automatic: string): { link: string | null } | { error: string } {
  const text = typed.trim()
  if (!text || text === automatic) return { link: null }
  const url = /^https:\/\//i.test(text) ? URL.parse(text) : null
  // Every shop has a dot in its address.
  if (!url?.hostname.includes('.')) return { error: 'Enter a web address that starts with https://.' }
  if (url.username || url.password) return { error: 'Use an address without a username or a password.' }
  // Written out in full, with nothing in it that a browser would read differently.
  if (url.href.length > maxLink) return { error: `Use at most ${maxLink} characters.` }
  return { link: url.href }
}
