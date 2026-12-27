import { describe, expect, it } from 'vitest'
import type { Book } from '../../shared/books.ts'
import { matches, wordsOf } from './matching.ts'

const finds = (search: string, title: string, author = '') => matches({ title, author } as Book, wordsOf(search))

describe('the search on the shelf', () => {
  it.each([
    ['momo', 'Momo', 'Michael Ende'],
    ['  ENDE ', 'Momo', 'Michael Ende'],
    ['ende mo', 'Momo', 'Michael Ende'],
    ['misera', 'Les Misérables', 'Victor Hugo'],
    ['misérables', 'Les Miserables', 'Victor Hugo'],
    ['muller', 'Atemschaukel', 'Herta Müller'],
    ['mueller', 'Atemschaukel', 'Herta Müller'],
    ['müller', 'Atemschaukel', 'Herta Mu\u0308ller'],
    ['oedoen', 'Ödön', ''],
    ['strasse', 'Die Straße', ''],
    ['jrr tolkien', 'The Hobbit', 'J.R.R. Tolkien'],
    ["ender's", 'Ender’s Game', 'Orson Scott Card'],
    ['война', 'Война и мир', ''],
    ['harry-potter', 'Harry Potter und der Stein der Weisen', ''],
    ['Harry-P', 'Harry Potter und der Stein der Weisen', ''],
    ['werke/georg', 'Werke/ Georg Wilhelm Friedrich Hegel', ''],
    ['J.R.R.', 'The Hobbit', 'J. R. R. Tolkien'],
  ])('finds %j in %j by %j', (search, title, author) => {
    expect(finds(search, title, author)).toBe(true)
  })

  it.each([
    ['momo king', 'Momo', 'Michael Ende'],
    ['poe', 'Polen', ''],
    ['omom', 'Momo', ''],
    ['j.r.', 'Der Junge muss rennen', ''],
    ['potter-harry', 'Harry Potter', ''],
  ])('does not find %j in %j by %j', (search, title, author) => {
    expect(finds(search, title, author)).toBe(false)
  })

  it('has no words in an empty text', () => {
    expect(wordsOf(' \n')).toEqual([])
    expect(wordsOf('…')).toEqual([])
  })
})
