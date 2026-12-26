import { describe, expect, it } from 'vitest'
import { automaticLinks, readLink } from './shops.ts'

describe('automatic links', () => {
  const book = { title: 'Momo', author: 'Michael Ende', isbn: '9783522202107' }

  it('use the ISBN', () => {
    expect(automaticLinks(book)).toEqual({
      amazon: 'https://www.amazon.de/s?k=9783522202107',
      thalia: 'https://www.thalia.de/shop/home/suchartikel/EAN9783522202107',
    })
  })

  it('search for title and author without one', () => {
    expect(automaticLinks({ ...book, isbn: null })).toEqual({
      amazon: 'https://www.amazon.de/s?k=Momo+Michael+Ende',
      thalia: 'https://www.thalia.de/suche?sq=Momo+Michael+Ende',
    })
  })

  it.each(['Müller & Söhne: 100% "wahr"?', 'a=b&k=c#d/../e+f', '<script>alert(1)</script>', '日本 📚', 'javascript:x'])(
    'keep every character of "%s", and nothing in it changes the address',
    (title) => {
      const { amazon, thalia } = automaticLinks({ ...book, isbn: null, title })
      for (const [link, start, name] of [
        [amazon, 'https://www.amazon.de/s', 'k'],
        [thalia, 'https://www.thalia.de/suche', 'sq'],
      ] as const) {
        const url = new URL(link)
        expect(url.origin + url.pathname + url.hash).toBe(start)
        expect([...url.searchParams]).toEqual([[name, `${title} Michael Ende`]])
      }
    },
  )
})

describe('own links', () => {
  const automatic = 'https://www.amazon.de/s?k=9783522202107'

  it('are normal web addresses', () => {
    expect(readLink(' https://shop.example/Müller?a=1&b=2#c ', automatic)).toEqual({
      link: 'https://shop.example/M%C3%BCller?a=1&b=2#c',
    })
    expect(readLink('HTTPS://Shop.Example', automatic)).toEqual({ link: 'https://shop.example/' })
  })

  it('are none when the field is empty or still has the automatic one', () => {
    for (const text of ['', '  ', automatic, ` ${automatic} `]) expect(readLink(text, automatic)).toEqual({ link: null })
  })

  it.each([
    'javascript:alert(1)',
    'https:alert(1)',
    ' javascript:alert(1)//https://a.example',
    'java\nscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'http://shop.example',
    '//shop.example',
    'www.shop.example',
    'https://',
    'https://shop',
    'https://sh op.example',
  ])('are not "%s"', (text) => {
    expect(readLink(text, automatic)).toEqual({ error: 'Enter a web address that starts with https://.' })
  })

  it('have no username or password', () => {
    for (const text of ['https://www.amazon.de@evil.example', 'https://a:b@evil.example', 'https://:b@evil.example']) {
      expect(readLink(text, automatic)).toEqual({ error: 'Use an address without a username or a password.' })
    }
  })

  it('have at most 2000 characters, written out in full', () => {
    const start = 'https://shop.example/'
    const fits = start + 'a'.repeat(2000 - start.length)
    expect(readLink(fits, automatic)).toEqual({ link: fits })
    for (const text of [`${fits}a`, start + 'ü'.repeat(500)]) {
      expect(readLink(text, automatic)).toEqual({ error: 'Use at most 2000 characters.' })
    }
  })
})
