import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FoundBook } from '../../../shared/books.ts'
import AddBookOverlay from './AddBookOverlay.vue'
import BarcodeScanner from './BarcodeScanner.vue'
import SwipeRow from './SwipeRow.vue'
import { addDialogs } from './testDialog.ts'

enableAutoUnmount(afterEach)

vi.mock('../barcodes.ts', () => ({ loadReader: () => new Promise(() => {}) }))

const momo: FoundBook = {
  title: 'Momo',
  author: 'Michael Ende',
  isbn: '9783522202107',
  pages: 304,
  year: 2018,
  googleId: null,
  coverUrl: null,
}
const hailMary: FoundBook = {
  title: 'Project Hail Mary',
  author: 'Andy Weir',
  isbn: null,
  pages: null,
  year: null,
  googleId: '-Ff2DwAAQBAJ',
  coverUrl: 'https://books.google.com/small',
}

type Answer = (address: URL, options?: RequestInit) => Response | Promise<Response>
let answers: { search: Answer; covers: Answer; cover: Answer; add: Answer }
const results = (books: FoundBook[], incomplete = false) => () => Response.json({ books, incomplete })

const fetchMock = vi.fn<typeof fetch>(async (path, options) => {
  const address = new URL(path as string, 'http://localhost')
  const call = options?.method ? 'add' : (address.pathname.split('/').at(-1) as keyof typeof answers)
  return answers[call](address, options)
})
const calls = (path: string) =>
  fetchMock.mock.calls.map(([called]) => String(called)).filter((called) => called.startsWith(`/api/books${path}`))

let isPhone: boolean

beforeEach(() => {
  addDialogs()
  isPhone = false
  vi.stubGlobal('matchMedia', () => ({ matches: isPhone }))
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockClear()
  answers = {
    search: results([momo]),
    covers: () => Response.json({}),
    cover: () => Response.json(null),
    add: () => Response.json({ id: 1 }, { status: 201 }),
  }
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function open(props = {}) {
  const page = mount(AddBookOverlay, { attachTo: document.body, props })
  const visible = <Type extends HTMLElement = HTMLElement>(selector: string) =>
    page.findAll<Type>(selector).filter((found) => {
      for (let e: HTMLElement | null = found.element; e; e = e.parentElement) {
        if (e.style.display === 'none') return false
      }
      return true
    })
  const button = (name: string) =>
    visible<HTMLButtonElement>('button').find((found) => (found.attributes('aria-label') ?? found.text()) === name)!
  const input = (label: string) => {
    const id = visible('label').find((found) => found.text() === label)!.attributes('for')
    return page.get<HTMLInputElement>(`[id="${id}"]`)
  }
  const search = page.get<HTMLInputElement>('input[name="search"]')
  return {
    page,
    button,
    input,
    search,
    title: () => page.get('h2').text(),
    list: () => visible('li button'),
    status: () => visible('[role="status"]').map((found) => found.text()).filter(Boolean).join(' '),
    errors: () => visible('[role="alert"]').map((found) => found.text()),
    click: async (name: string) => {
      button(name).element.focus()
      button(name).element.click()
      await flushPromises()
    },
    /** Types the text and presses the search button. */
    type: async (text: string) => {
      await search.setValue(text)
      button('Search').element.click()
      await flushPromises()
    },
    choose: async (index = 0) => {
      const chosen = visible('li button')[index]!
      chosen.element.focus()
      await chosen.trigger('click')
      await flushPromises()
    },
    submit: async () => {
      button('Add to shelf').element.focus()
      await page.get('form.book').trigger('submit')
      await flushPromises()
    },
    sent: () => JSON.parse(fetchMock.mock.calls.filter(([, options]) => options?.body).at(-1)![1]!.body as string),
  }
}

describe('the search', () => {
  it('starts with its button and shows what there is to know', async () => {
    answers.search = results([momo, { ...momo, title: 'Ohne alles', author: '', year: null, pages: null, isbn: null }])
    const overlay = open()
    expect(overlay.title()).toBe('Add a book')
    await overlay.type('momo & größe')
    expect(calls('/search')).toEqual([`/api/books/search?q=${encodeURIComponent('momo & größe').replaceAll('%20', '+')}`])
    const [first, second] = overlay.list()
    expect(first!.get('strong').text()).toBe('Momo')
    expect(first!.text()).toContain('Michael Ende')
    expect(first!.text()).toContain('2018, 304\u00a0pages')
    expect(second!.get('strong').text()).toBe('Ohne alles')
    expect(second!.text()).not.toMatch(/pages|null|,/)
    expect(overlay.status()).toBe('2 books found.')
  })

  it('never starts by typing alone', async () => {
    const overlay = open()
    for (const text of ['momo', '978-3-522-20210-7', '978-3-522-20210-8']) {
      await overlay.search.setValue(text)
      await vi.advanceTimersByTimeAsync(5000)
      expect([overlay.status(), overlay.errors()]).toEqual(['', []])
    }
    expect(calls('/search')).toEqual([])
    await overlay.type('momo')
    expect(calls('/search')).toEqual(['/api/books/search?q=momo'])
  })

  it('needs a text', async () => {
    const overlay = open()
    const isDisabled = () => overlay.button('Search').element.disabled
    expect(isDisabled()).toBe(true)
    await overlay.search.setValue('  ')
    expect(isDisabled()).toBe(true)
    await overlay.page.get('form').trigger('submit')
    expect(calls('/search')).toEqual([])
    await overlay.search.setValue('E')
    expect(isDisabled()).toBe(false)
  })

  it('also starts with Enter and for short titles, and not again for the same text', async () => {
    const overlay = open()
    await overlay.search.setValue('Es')
    await overlay.page.get('form').trigger('submit')
    expect(calls('/search')).toEqual(['/api/books/search?q=Es'])
    await overlay.click('Search')
    expect(calls('/search')).toHaveLength(1)
  })

  it('says that an ISBN has a wrong digit', async () => {
    const overlay = open()
    await overlay.type('978-3-522-20210-8')
    expect(overlay.errors()).toEqual(['This is no valid ISBN. Check the digits.'])
    await overlay.search.setValue('3-522-20210-1')
    expect(overlay.errors()).toEqual([])
    await overlay.click('Search')
    expect(overlay.errors()).toEqual(['This is no valid ISBN. Check the digits.'])
    expect(calls('/search')).toHaveLength(0)
  })

  it('takes the old books away as soon as the text is a different one', async () => {
    answers.search = results([hailMary, momo])
    const overlay = open()
    await overlay.type('momo')
    overlay.search.element.focus()
    // Still the same search.
    await overlay.search.setValue('momo ')
    expect(overlay.list()).toHaveLength(2)
    await overlay.search.setValue('momo e')
    expect([overlay.list().length, overlay.status()]).toEqual([0, ''])
    expect(document.activeElement).toBe(overlay.search.element)
    await overlay.click('Search')
    expect([overlay.list().length, overlay.status()]).toEqual([2, '2 books found.'])
  })

  it('stops when the text changes, and shows no answer to the old one', async () => {
    let finish = (_response: Response) => {}
    answers.search = () => new Promise((resolve) => (finish = resolve))
    const overlay = open()
    await overlay.type('mom')
    expect(overlay.status()).toBe('Searching…')
    await overlay.search.setValue('momo')
    finish(Response.json({ books: [hailMary], incomplete: false }))
    await flushPromises()
    expect([overlay.list().length, overlay.status()]).toEqual([0, ''])
  })

  it('never lets an older answer replace a newer one', async () => {
    let finishFirst = (_response: Response) => {}
    const signals: AbortSignal[] = []
    answers.search = (address, options) => {
      signals.push(options!.signal!)
      if (address.searchParams.get('q') === 'mom') return new Promise((resolve) => (finishFirst = resolve))
      return results([momo])()
    }
    const overlay = open()
    await overlay.type('mom')
    expect(overlay.status()).toBe('Searching…')
    await overlay.type('momo')
    expect(signals[0]!.aborted).toBe(true)
    finishFirst(Response.json({ books: [hailMary], incomplete: false }))
    await flushPromises()
    expect(overlay.list().map((found) => found.get('strong').text())).toEqual(['Momo'])
  })

  it('does not show an old error while it searches again', async () => {
    answers.search = () => new Response(null, { status: 500 })
    const overlay = open()
    await overlay.type('momo')
    expect(overlay.errors()).toHaveLength(1)
    answers.search = () => new Promise(() => {})
    await overlay.type('momo ende')
    expect([overlay.status(), overlay.errors()]).toEqual(['Searching…', []])
  })

  it.each([
    [results([]), 'No matching books.', []],
    [results([], true), 'No matching books, but not every service could be reached. Try again later.', []],
    [
      () => Response.json({ errors: { form: 'The book search can’t be reached.' } }, { status: 503 }),
      '',
      ['The book search can’t be reached.'],
    ],
    [() => Promise.reject(new TypeError('Failed to fetch')), '', ['Something went wrong. Try again in a moment.']],
  ])('says when there is nothing to show (%#)', async (answer, status, errors) => {
    const overlay = open()
    answers.search = answer
    await overlay.type('momo')
    expect(overlay.status()).toBe(status)
    expect(overlay.errors()).toEqual(errors)
    answers.search = results([momo])
    await overlay.type('momo ende')
    expect(overlay.errors()).toEqual([])
    expect(overlay.list()).toHaveLength(1)
  })

  it('shows plain covers first, and real ones as soon as they are known', async () => {
    let finish = (_response: Response) => {}
    answers.covers = () => new Promise((resolve) => (finish = resolve))
    answers.search = results([hailMary, momo])
    const overlay = open()
    await overlay.type('momo')
    expect(calls('/covers')).toEqual(['/api/books/covers?isbns=9783522202107'])
    expect(overlay.list()[1]!.find('img').exists()).toBe(false)
    expect(overlay.list()[0]!.get('img').attributes('src')).toBe(hailMary.coverUrl)
    finish(Response.json({ 9783522202107: 'https://covers.openlibrary.org/b/id/1-M.jpg' }))
    await flushPromises()
    const image = overlay.list()[1]!.get('img')
    expect(image.attributes('src')).toBe('https://covers.openlibrary.org/b/id/1-M.jpg')
    // A hidden picture would else only start to load when it is shown.
    expect(image.attributes('loading')).toBeUndefined()
    await image.trigger('error')
    expect(overlay.list()[1]!.find('img').exists()).toBe(false)
  })

  it('names Google and links to each book from there', async () => {
    answers.search = results([hailMary])
    const overlay = open()
    await overlay.type('hail mary')
    const link = overlay.page.get('li a')
    expect(link.attributes('href')).toBe('https://books.google.com/books?id=-Ff2DwAAQBAJ')
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toContain('noopener')
    expect(link.text()).toContain('Google Books')
    answers.search = results([momo])
    await overlay.type('momo')
    expect(overlay.page.text()).not.toContain('Google')
  })

  it('always has the logo of Google exactly once', async () => {
    answers.search = results([hailMary, momo])
    const overlay = open()
    const logos = () => overlay.page.findAll('img[alt="Powered by Google"]')
    expect(logos()).toHaveLength(1)
    const [logo] = logos()
    // Directly below the field.
    expect(overlay.page.get('form').element.nextElementSibling!.contains(logo!.element)).toBe(true)
    await overlay.type('hail mary')
    expect(logos().map(({ element }) => element)).toEqual([logo!.element])
    answers.search = results([momo])
    await overlay.type('momo')
    expect(logos()).toHaveLength(1)
  })

  it('shows the first 5 of each part, and the others with a button', async () => {
    const many = (count: number, book: FoundBook) => Array.from({ length: count }, (_, i) => ({ ...book, title: `${book.title} ${i + 1}` }))
    answers.search = results([...many(7, hailMary), ...many(6, momo)])
    const overlay = open()
    await overlay.type('hail mary')
    const titles = () => overlay.list().map((found) => found.get('strong').text())
    const [google, library] = [many(7, hailMary), many(6, momo)].map((books) => books.map(({ title }) => title))
    expect(titles()).toEqual([...google!.slice(0, 5), ...library!.slice(0, 5)])
    expect(overlay.status()).toBe('13 books found.')

    await overlay.click('Show 2 more from Google Books')
    expect(titles()).toEqual([...google!, ...library!.slice(0, 5)])
    // The button is gone, so the keyboard goes on with the first new book.
    expect(document.activeElement).toBe(overlay.list()[5]!.element)
    expect(overlay.button('Show 2 more from Google Books')).toBeUndefined()

    // Still open on the way back from a book.
    await overlay.choose(6)
    await overlay.click('Back')
    expect(document.activeElement).toBe(overlay.list()[6]!.element)
    await overlay.click('Show 1 more from the German National Library')
    expect(titles()).toEqual([...google!, ...library!])

    await overlay.type('hail mary weir')
    expect(titles()).toHaveLength(10)
  })

  it('needs no button for 5 books', async () => {
    answers.search = results(Array(5).fill(momo))
    const overlay = open()
    await overlay.type('momo')
    expect(overlay.list()).toHaveLength(5)
    expect(overlay.page.text()).not.toContain('more')
  })

  it('can be repeated when a service was missing', async () => {
    answers.search = results([momo], true)
    const overlay = open()
    await overlay.type('momo')
    answers.search = results([hailMary, momo])
    await overlay.page.get('form').trigger('submit')
    // The new list starts at its top, as there is none in between.
    expect([overlay.list().length, overlay.status()]).toEqual([0, 'Searching…'])
    await flushPromises()
    expect(overlay.list()).toHaveLength(2)
    await overlay.page.get('form').trigger('submit')
    expect(calls('/search')).toHaveLength(2)
  })

  it('shows where the books of Google end and those of the library start', async () => {
    answers.search = results([hailMary, momo])
    const overlay = open()
    await overlay.type('hail mary')
    const parts = () => overlay.page.findAll('ul').map((list) => [list.attributes('aria-label'), list.findAll('strong').map((title) => title.text())])
    expect(parts()).toEqual([
      ['Google Books search results', ['Project Hail Mary']],
      ['From the German National Library', ['Momo']],
    ])
    const headings = () => overlay.page.findAll('h3').map((heading) => heading.text())
    expect(headings()).toEqual(['Google Books search results', 'From the German National Library'])
    // On its own, the library still has its heading, as the logo of Google is above it.
    answers.search = results([momo])
    await overlay.type('momo')
    expect(parts()).toEqual([['From the German National Library', ['Momo']]])
    expect(headings()).toEqual(['From the German National Library'])
  })

  it('never shows the cover of an older result', async () => {
    answers.search = results([hailMary])
    const overlay = open()
    await overlay.type('hail mary')
    await overlay.list()[0]!.get('img').trigger('load')
    answers.search = results([{ ...hailMary, googleId: 'XvApAQAAMAAJ', coverUrl: 'https://books.google.com/other' }])
    await overlay.type('hail mary weir')
    expect(overlay.list()[0]!.findAll('img').map((image) => image.attributes('src'))).toEqual(['https://books.google.com/other'])
  })

  it('never takes a found text for HTML', async () => {
    answers.search = results([{ ...momo, title: '<img src=x onerror=alert(1)>' }])
    const overlay = open()
    await overlay.type('momo')
    expect(overlay.list()[0]!.find('img').exists()).toBe(false)
    expect(overlay.list()[0]!.get('strong').text()).toBe('<img src=x onerror=alert(1)>')
  })
})

describe('a found book', () => {
  it('shows its details and can be added as it is', async () => {
    const overlay = open()
    await overlay.type('momo')
    await overlay.choose()
    expect(overlay.title()).toBe('Add this book')
    expect(document.activeElement).toBe(overlay.page.get('h2').element)
    const text = overlay.page.get('form.book').text()
    expect(text).toContain('Michael Ende')
    expect(text).toContain('ISBN 978-3522202107')
    expect(text).toContain('304 pages')
    expect(calls('/cover?')).toEqual(['/api/books/cover?isbn=9783522202107'])
    await overlay.submit()
    expect(overlay.sent()).toEqual({
      title: 'Momo',
      author: 'Michael Ende',
      isbn: '9783522202107',
      pages: '304',
      googleId: null,
      owned: true,
      reading: null,
      timesRead: 0,
      rating: null,
      comment: '',
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    })
    expect(overlay.page.emitted('added')).toEqual([[{ id: 1 }]])
  })

  it('shows the cover that it gets, and where it comes from', async () => {
    answers.cover = () => Response.json({ url: 'https://books.google.com/large', googleId: 'XvApAQAAMAAJ' })
    const overlay = open()
    await overlay.type('momo')
    await overlay.choose()
    expect(overlay.page.get('form.book .cover img').attributes('src')).toBe('https://books.google.com/large')
    expect(overlay.page.get('form.book a').attributes('href')).toBe('https://books.google.com/books?id=XvApAQAAMAAJ')
    expect(overlay.page.find('form.book img[alt="Powered by Google"]').exists()).toBe(true)
  })

  it('keeps the cover from the list until the other one is loaded', async () => {
    let finish = (_response: Response) => {}
    answers.cover = () => new Promise((resolve) => (finish = resolve))
    answers.search = results([hailMary])
    const overlay = open()
    await overlay.type('hail mary')
    await overlay.choose()
    const images = () => overlay.page.findAll('form.book .cover img')
    const addresses = () => images().map((image) => image.attributes('src'))
    await images()[0]!.trigger('load')
    finish(Response.json({ url: 'https://covers.openlibrary.org/b/id/1-L.jpg', googleId: null }))
    await flushPromises()
    expect(addresses()).toEqual([hailMary.coverUrl, 'https://covers.openlibrary.org/b/id/1-L.jpg'])
    await images()[1]!.trigger('load')
    expect(addresses()).toEqual(['https://covers.openlibrary.org/b/id/1-L.jpg'])
    await images()[0]!.trigger('error')
    expect(addresses()).toEqual([])
  })

  describe('while its cover is being looked for', () => {
    async function choose(book: FoundBook) {
      let finish = (_response: Response) => {}
      answers.cover = () => new Promise((resolve) => (finish = resolve))
      answers.search = results([book])
      const overlay = open()
      await overlay.type('momo')
      await overlay.choose()
      const cover = overlay.page.get('form.book .cover')
      return {
        overlay,
        /** Without its title, the plain cover does not look final. */
        looksFinal: () => !cover.find('svg').exists() && cover.text() === book.title,
        image: () => cover.get('img'),
        finish: async (answer: unknown) => {
          finish(Response.json(answer))
          await flushPromises()
        },
      }
    }

    it('shows so until the picture is there', async () => {
      const { looksFinal, image, finish } = await choose(momo)
      expect(looksFinal()).toBe(false)
      await finish({ url: 'https://covers.openlibrary.org/b/id/1-L.jpg', googleId: null })
      expect(looksFinal()).toBe(false)
      await image().trigger('load')
      expect(looksFinal()).toBe(true)
    })

    it('ends when there is none, or when it cannot be loaded', async () => {
      const first = await choose(momo)
      await first.finish(null)
      expect(first.looksFinal()).toBe(true)
      const second = await choose(momo)
      await second.finish({ url: 'https://covers.openlibrary.org/b/id/1-L.jpg', googleId: null })
      await second.image().trigger('error')
      expect(second.looksFinal()).toBe(true)
    })

    it('ends when nobody answers', async () => {
      answers.cover = () => Promise.reject(new TypeError('Failed to fetch'))
      const overlay = open()
      await overlay.type('momo')
      await overlay.choose()
      expect(overlay.page.find('form.book .cover svg').exists()).toBe(false)
    })

    it('is quiet when the small picture from the list is already there', async () => {
      const { looksFinal, image } = await choose(hailMary)
      await image().trigger('load')
      expect(looksFinal()).toBe(true)
    })
  })

  it('never goes back to a cover that loads too late', async () => {
    let finish = (_response: Response) => {}
    answers.cover = () => new Promise((resolve) => (finish = resolve))
    answers.search = results([hailMary])
    const overlay = open()
    await overlay.type('hail mary')
    await overlay.choose()
    const slow = overlay.page.get('form.book .cover img').element
    finish(Response.json({ url: 'https://covers.openlibrary.org/b/id/1-L.jpg', googleId: null }))
    await flushPromises()
    await overlay.page.get('form.book .cover img').trigger('load')
    slow.dispatchEvent(new Event('load'))
    await flushPromises()
    expect(overlay.page.findAll('form.book .cover img').map((image) => image.attributes('src'))).toEqual([
      'https://covers.openlibrary.org/b/id/1-L.jpg',
    ])
  })

  it('can be edited, and keeps the changes when the user goes back a step', async () => {
    answers.search = results([hailMary])
    const overlay = open()
    await overlay.type('hail mary')
    await overlay.choose()
    await overlay.click('Edit')
    expect(document.activeElement).toBe(overlay.input('Title').element)
    expect(overlay.input('Title').element.value).toBe('Project Hail Mary')
    expect(overlay.input('Pages').element.value).toBe('')
    await overlay.input('Pages').setValue('497')
    await overlay.click('Back')
    expect(overlay.title()).toBe('Add this book')
    expect(overlay.page.get('form.book').text()).toContain('497 pages')
    await overlay.submit()
    expect(overlay.sent()).toMatchObject({ title: 'Project Hail Mary', pages: '497', googleId: '-Ff2DwAAQBAJ' })
  })

  describe('with another ISBN', () => {
    const isbn = '9783499255007'
    const coverOf = (id: string | null) => ({ url: `https://covers.example/${id}`, googleId: id })
    async function edit(book: FoundBook, text: string) {
      answers.search = results([book])
      const overlay = open()
      await overlay.type('hail mary')
      await overlay.choose()
      await overlay.click('Edit')
      await overlay.input('ISBN').setValue(text)
      await flushPromises()
      return overlay
    }
    const shown = (overlay: ReturnType<typeof open>) =>
      overlay.page.findAll('form.book .cover img').map((image) => image.attributes('src'))
    const link = (overlay: ReturnType<typeof open>) => {
      const found = overlay.page.find('form.book a')
      return found.exists() && found.attributes('href')!.split('id=')[1]
    }

    it('shows the cover of that ISBN and no longer belongs to the old book at Google', async () => {
      answers.cover = (address) => Response.json(coverOf(address.searchParams.get('googleId')))
      const overlay = await edit({ ...hailMary, isbn: '9780593135211' }, '978-3-499-25500-7')
      expect(calls('/cover?')).toEqual([
        '/api/books/cover?isbn=9780593135211&googleId=-Ff2DwAAQBAJ',
        `/api/books/cover?isbn=${isbn}`,
      ])
      expect(link(overlay)).toBe(false)
      await overlay.click('Back')
      expect(shown(overlay)).toEqual(['https://covers.example/null'])
      await overlay.submit()
      expect(overlay.sent()).toMatchObject({ isbn: '978-3-499-25500-7', googleId: null })
    })

    it('never shows the old cover until the new one is known', async () => {
      answers.cover = () => Response.json(coverOf('-Ff2DwAAQBAJ'))
      const overlay = await edit({ ...hailMary, isbn: '9780593135211' }, '978')
      await overlay.page.get('form.book .cover img').trigger('load')
      answers.cover = () => new Promise(() => {})
      await overlay.input('ISBN').setValue(isbn)
      await overlay.click('Back')
      expect(shown(overlay)).toEqual([])
    })

    it('belongs to the old book again when the old ISBN comes back', async () => {
      answers.cover = (address) => Response.json(coverOf(address.searchParams.get('googleId')))
      const overlay = await edit({ ...hailMary, isbn: '9780593135211' }, isbn)
      await overlay.input('ISBN').setValue('0-593-13521-0')
      await overlay.click('Back')
      expect(link(overlay)).toBe('-Ff2DwAAQBAJ')
      expect(shown(overlay)).toEqual(['https://covers.example/-Ff2DwAAQBAJ'])
    })

    it.each([
      ['removed', { ...hailMary, isbn: '9780593135211' }, '', '/api/books/cover?googleId=-Ff2DwAAQBAJ'],
      ['added', hailMary, isbn, `/api/books/cover?isbn=${isbn}&googleId=-Ff2DwAAQBAJ`],
    ])('stays the same book at Google when the ISBN is only %s', async (_case, book, text, question) => {
      const overlay = await edit(book, text)
      expect(calls('/cover?').at(-1)).toBe(question)
      expect(link(overlay)).toBe('-Ff2DwAAQBAJ')
      await overlay.submit()
      expect(overlay.sent()).toMatchObject({ isbn: text, googleId: '-Ff2DwAAQBAJ' })
    })

    it('has a plain cover when nothing is left to find one with', async () => {
      answers.cover = () => Response.json(coverOf('XvApAQAAMAAJ'))
      const overlay = await edit(momo, '')
      expect(calls('/cover?')).toHaveLength(1)
      expect(link(overlay)).toBe(false)
      await overlay.click('Back')
      expect(shown(overlay)).toEqual([])
    })
  })

  it('still shows its cover after "Edit", without loading it again', async () => {
    answers.search = results([hailMary])
    answers.cover = () => Response.json({ url: hailMary.coverUrl, googleId: hailMary.googleId })
    const overlay = open()
    await overlay.type('hail mary')
    await overlay.choose()
    const picture = overlay.page.get('form.book .cover img')
    await picture.trigger('load')
    await overlay.click('Edit')
    await overlay.click('Back')
    const again = overlay.page.get('form.book .cover img')
    expect(again.element).toBe(picture.element)
    expect(again.classes()).not.toContain('waiting')
  })

  it('without an author starts with the fields', async () => {
    answers.search = results([{ ...momo, author: '' }])
    const overlay = open()
    await overlay.type('momo')
    await overlay.choose()
    expect(document.activeElement).toBe(overlay.input('Author').element)
  })

  it('leads back to its place in the results', async () => {
    answers.search = results([hailMary, momo])
    const overlay = open()
    await overlay.type('momo')
    await overlay.choose(1)
    await overlay.input('Your comment').setValue('Great.')
    await overlay.click('Back')
    expect(overlay.title()).toBe('Add a book')
    expect(overlay.search.element.value).toBe('momo')
    expect(document.activeElement).toBe(overlay.list()[1]!.element)
    expect(calls('/search')).toHaveLength(1)
    // The own words stay when another edition is chosen.
    await overlay.choose(0)
    expect(overlay.input('Your comment').element.value).toBe('Great.')
    expect(overlay.page.get('form.book strong').text()).toBe('Project Hail Mary')
  })

  it('opens the fields when something in them is wrong', async () => {
    answers.add = () => Response.json({ errors: { pages: 'Use a number from 1 to 9999.' } }, { status: 400 })
    const overlay = open()
    await overlay.type('momo')
    await overlay.choose()
    await overlay.submit()
    expect(overlay.errors()).toEqual(['Use a number from 1 to 9999.'])
    expect(document.activeElement).toBe(overlay.input('Pages').element)
    expect(overlay.page.emitted('added')).toBeUndefined()
  })
})

describe('typing in a book', () => {
  it('sends the fields and shows what is wrong', async () => {
    answers.add = () => Response.json({ errors: { title: 'Enter a title.', author: 'Enter an author.' } }, { status: 400 })
    const overlay = open()
    await overlay.click('Type it in')
    expect(overlay.title()).toBe('Type in a book')
    expect(document.activeElement).toBe(overlay.input('Title').element)
    await overlay.submit()
    expect(overlay.errors()).toEqual(['Enter a title.', 'Enter an author.'])
    expect(document.activeElement).toBe(overlay.input('Title').element)

    answers.add = () => Promise.reject(new TypeError('Failed to fetch'))
    await overlay.input('Title').setValue('Meine Reise')
    await overlay.input('Author').setValue('Oma')
    await overlay.submit()
    expect(overlay.errors()).toEqual(['Something went wrong. Try again in a moment.'])
    expect(overlay.sent()).toMatchObject({ title: 'Meine Reise', author: 'Oma', isbn: '', pages: '', googleId: null })
  })

  it('stays open and says so when the shelf became full in the meantime', async () => {
    answers.add = () => Response.json({ errors: { form: 'Your shelf is full.' } }, { status: 409 })
    const overlay = open()
    await overlay.click('Type it in')
    await overlay.submit()
    expect(overlay.errors()).toEqual(['Your shelf is full.'])
    expect(overlay.page.emitted('added')).toBeUndefined()
  })

  it('keeps the values when the user searches again in between', async () => {
    const overlay = open()
    await overlay.click('Type it in')
    await overlay.input('Title').setValue('Meine Reise')
    await overlay.click('Back')
    expect(document.activeElement).toBe(overlay.button('Type it in').element)
    await overlay.type('momo')
    await overlay.choose()
    await overlay.click('Back')
    await overlay.click('Type it in')
    expect(overlay.input('Title').element.value).toBe('Meine Reise')
  })

  it('has no buttons for covers', async () => {
    const overlay = open()
    await overlay.click('Type it in')
    expect(overlay.page.findAll('button').filter((button) => button.text().includes('cover'))).toEqual([])
  })

  it('starts with the ISBN that was not found', async () => {
    answers.search = results([])
    const overlay = open()
    await overlay.type('978-3-522-20210-7')
    await overlay.click('Type it in')
    expect(overlay.input('ISBN').element.value).toBe('978-3-522-20210-7')
  })
})

describe('the ISBN from the search', () => {
  const typeIn = async (overlay: ReturnType<typeof open>, text: string) => {
    await overlay.type(text)
    await overlay.click('Type it in')
    return overlay.input('ISBN').element.value
  }

  it('is replaced by the next one', async () => {
    const overlay = open()
    expect(await typeIn(overlay, '978-3-499-25500-7')).toBe('978-3-499-25500-7')
    await overlay.click('Back')
    expect(await typeIn(overlay, '9783446252004')).toBe('9783446252004')
    await overlay.click('Back')
  })

  it('goes away when the next search is for something else', async () => {
    const overlay = open()
    await typeIn(overlay, '978-3-499-25500-7')
    await overlay.click('Back')
    expect(await typeIn(overlay, 'momo')).toBe('')
    await overlay.click('Back')
    expect(await typeIn(overlay, '9783446252004')).toBe('9783446252004')
  })

  it.each(['', '3-551-55167-7'])('never replaces what the user has made of it: "%s"', async (own) => {
    const overlay = open()
    await typeIn(overlay, '978-3-499-25500-7')
    await overlay.input('ISBN').setValue(own)
    await overlay.click('Back')
    await overlay.click('Type it in')
    expect(overlay.input('ISBN').element.value).toBe(own)
    await overlay.click('Back')
    expect(await typeIn(overlay, '9783446252004')).toBe(own)
    await overlay.click('Back')
    expect(await typeIn(overlay, 'momo')).toBe(own)
  })

  it('does not come back into a field that the user has emptied', async () => {
    const overlay = open()
    await typeIn(overlay, 'momo')
    await overlay.input('ISBN').setValue('3-551-55167-7')
    await overlay.click('Back')
    expect(await typeIn(overlay, '978-3-499-25500-7')).toBe('3-551-55167-7')
    await overlay.input('ISBN').setValue('')
    await overlay.click('Back')
    await overlay.click('Type it in')
    expect(overlay.input('ISBN').element.value).toBe('')
  })
})

describe('the scanner', () => {
  // The scanner itself has its own tests. Here, there is no camera.
  const scan = async (overlay: ReturnType<typeof open>, isbn = '9783522202107') => {
    await overlay.click('Scan the barcode')
    overlay.page.getComponent(BarcodeScanner).vm.$emit('found', isbn)
    await flushPromises()
  }
  beforeEach(() => {
    isPhone = true
  })

  it('is only there on phones', () => {
    expect(open().button('Scan the barcode')).toBeDefined()
    isPhone = false
    expect(open().button('Scan the barcode')).toBeUndefined()
  })

  it('opens and leads back to the button', async () => {
    const overlay = open()
    await overlay.click('Scan the barcode')
    expect(overlay.title()).toBe('Scan the barcode')
    expect(overlay.button('Add to shelf')).toBeUndefined()
    expect(overlay.button('Type it in')).toBeUndefined()
    await overlay.click('Back')
    expect(overlay.title()).toBe('Add a book')
    expect(overlay.page.findComponent(BarcodeScanner).exists()).toBe(false)
    expect(document.activeElement).toBe(overlay.button('Scan the barcode').element)
  })

  it('opens the book when there is only one, and keeps it in the results', async () => {
    const overlay = open()
    await scan(overlay)
    expect(calls('/search')).toEqual(['/api/books/search?q=9783522202107'])
    expect(overlay.title()).toBe('Add this book')
    await overlay.click('Back')
    expect(overlay.search.element.value).toBe('9783522202107')
    expect(overlay.list()).toHaveLength(1)
    // The same book once more.
    await scan(overlay)
    expect(overlay.title()).toBe('Add this book')
  })

  it('shows the list when there are several', async () => {
    answers.search = results([momo, hailMary])
    const overlay = open()
    await scan(overlay)
    expect(overlay.title()).toBe('Add a book')
    expect(overlay.list()).toHaveLength(2)
  })

  it('leads to the fields with the ISBN when nothing is found', async () => {
    answers.search = results([])
    const overlay = open()
    await scan(overlay)
    expect(overlay.status()).toBe('No matching books.')
    await overlay.click('Type it in')
    expect(overlay.input('ISBN').element.value).toBe('9783522202107')
  })

  it('does not open the book when the user has already gone on', async () => {
    let answer = (_: Response) => {}
    answers.search = () => new Promise((resolve) => (answer = resolve))
    const overlay = open()
    await scan(overlay)
    await overlay.click('Type it in')
    answer(results([momo])())
    await flushPromises()
    expect(overlay.title()).toBe('Type in a book')
  })

  it('without a camera leads to the search field', async () => {
    const overlay = open()
    await overlay.click('Scan the barcode')
    overlay.page.getComponent(BarcodeScanner).vm.$emit('type')
    await flushPromises()
    expect(document.activeElement).toBe(overlay.search.element)
  })
})

describe('the own details', () => {
  async function details() {
    const overlay = open()
    await overlay.click('Type it in')
    return overlay
  }

  it('are sent along', async () => {
    const overlay = await details()
    await overlay.page.get('input[name="owned"]').setValue(false)
    await overlay.click('One more time')
    await overlay.click('One more time')
    await overlay.click('One time less')
    await overlay.page.get('input[name="reading"]').setValue(true)
    await overlay.page.get('input[type="radio"][value="3.5"]').setValue(true)
    await overlay.input('Your comment').setValue('Good.')
    await overlay.submit()
    expect(overlay.sent()).toMatchObject({ owned: false, reading: 'now', timesRead: 1, rating: 3.5, comment: 'Good.' })
  })

  it('can say that the user is reading the book or wants to read it, but not both', async () => {
    const overlay = await details()
    const boxes = () =>
      overlay.page.findAll<HTMLInputElement>('[name="reading"], [name="wanted"]').map(({ element }) => element.checked)
    const wanted = overlay.page.get('input[name="wanted"]')
    expect(boxes()).toEqual([false, false])
    await wanted.setValue(true)
    expect(boxes()).toEqual([false, true])
    await overlay.page.get('input[name="reading"]').setValue(true)
    expect(boxes()).toEqual([true, false])
    await wanted.setValue(true)
    expect(boxes()).toEqual([false, true])
    await wanted.setValue(false)
    expect(boxes()).toEqual([false, false])
    await wanted.setValue(true)
    await overlay.submit()
    expect(overlay.sent()).toMatchObject({ reading: 'wanted', timesRead: 0 })
  })

  describe('with the page of a book that the user is reading', () => {
    async function reading() {
      const overlay = await details()
      await overlay.input('Pages').setValue('460')
      await overlay.page.get('input[name="reading"]').setValue(true)
      return { ...overlay, field: () => overlay.input('The page you’re on') }
    }

    it('change it with the buttons, within the pages that the book has by now', async () => {
      const overlay = await reading()
      expect(overlay.field().element.value).toBe('0')
      expect(overlay.page.get('.stepper').text()).toContain('of 460')
      await overlay.click('One page on')
      await overlay.click('One page on')
      await overlay.click('One page back')
      expect(overlay.field().element.value).toBe('1')
      await overlay.input('Pages').setValue('1')
      await overlay.click('One page on')
      expect(overlay.field().element.value).toBe('1')
      await overlay.input('Pages').setValue('')
      expect(overlay.page.get('.stepper').text()).not.toContain('of')
      await overlay.click('One page on')
      await overlay.submit()
      expect(overlay.sent()).toMatchObject({ reading: 'now', page: '2', pages: '' })
    })

    it('send a number as it was typed, also with Enter while the cursor is still in the field', async () => {
      const overlay = await reading()
      overlay.field().element.focus()
      await overlay.field().setValue('4x6')
      const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
      overlay.field().element.dispatchEvent(enter)
      // So the browser sends the form.
      expect(enter.defaultPrevented).toBe(false)
      await overlay.page.get('form.book').trigger('submit')
      await flushPromises()
      expect(overlay.sent()).toMatchObject({ page: '46' })
    })

    it('start at the beginning if the field is emptied', async () => {
      const overlay = await reading()
      await overlay.field().setValue('46')
      await overlay.field().setValue('')
      await overlay.field().trigger('blur')
      expect(overlay.field().element.value).toBe('0')
      await overlay.submit()
      expect(overlay.sent()).toMatchObject({ page: '0' })
    })

    it('say what is wrong with it at the field', async () => {
      const wrong = 'Use a number from 0 to 460.'
      answers.add = () => Response.json({ errors: { page: wrong } }, { status: 400 })
      const overlay = await reading()
      await overlay.field().setValue('999')
      await overlay.submit()
      const field = overlay.field()
      expect(overlay.errors()).toEqual([wrong])
      expect(field.element.value).toBe('999')
      expect(field.attributes('aria-invalid')).toBe('true')
      const texts = field.attributes('aria-describedby')!.split(' ').map((id) => document.getElementById(id)!.textContent)
      expect(texts).toEqual(['of 460', wrong])
      expect(document.activeElement).toBe(field.element)
    })
  })

  it('can’t say that the user wants to read a book they have already read', async () => {
    const overlay = await details()
    const wanted = overlay.page.get<HTMLInputElement>('input[name="wanted"]')
    const state = () => [wanted.element.checked, wanted.element.disabled]
    await wanted.setValue(true)
    expect(state()).toEqual([true, false])
    await overlay.click('One more time')
    expect(state()).toEqual([false, true])
    await overlay.click('One time less')
    expect(state()).toEqual([false, false])
    await wanted.setValue(true)
    expect(state()).toEqual([true, false])
  })

  it('no longer say that the user is reading the book once they have read it, unless they are reading it again', async () => {
    const overlay = await details()
    const reading = overlay.page.get<HTMLInputElement>('input[name="reading"]')
    await reading.setValue(true)
    await overlay.click('One time less')
    expect(reading.element.checked).toBe(true)
    await overlay.click('One more time')
    expect(reading.element.checked).toBe(false)
    await overlay.click('One more time')
    await reading.setValue(true)
    await overlay.click('One time less')
    expect(reading.element.checked).toBe(true)
    await overlay.submit()
    expect(overlay.sent()).toMatchObject({ reading: 'now', timesRead: 1 })
  })

  it('say in time how long a comment can be, but not for every letter', async () => {
    const overlay = await details()
    const comment = overlay.input('Your comment')
    const seen = () => {
      const id = comment.attributes('aria-describedby')
      return id && overlay.page.get(`[id="${id}"]`).text()
    }
    await comment.setValue('a'.repeat(449))
    expect([seen(), overlay.status()]).toEqual([undefined, ''])
    for (const length of [450, 480, 499]) {
      await comment.setValue('a'.repeat(length))
      const text = 'Use at most 500 characters.'
      expect([seen(), overlay.status()]).toEqual([text, text])
    }
    await comment.setValue('a'.repeat(500))
    const text = 'Limit of 500 characters reached.'
    expect([seen(), overlay.status()]).toEqual([text, text])
  })

  it('count from 0 to 99 and keep the focus at both ends', async () => {
    const overlay = await details()
    const count = () => overlay.page.get('output').text()
    await overlay.click('One time less')
    expect(count()).toBe('0')
    expect(document.activeElement).toBe(overlay.button('One time less').element)
    expect(overlay.button('One time less').attributes('aria-disabled')).toBe('true')
    for (let i = 0; i < 101; i++) await overlay.button('One more time').trigger('click')
    expect(count()).toBe('99')
    expect(overlay.button('One more time').attributes('aria-disabled')).toBe('true')
  })

  it('have a rating that can be taken back', async () => {
    const overlay = await details()
    const stars = overlay.page.findAll<HTMLInputElement>('input[type="radio"][aria-label]')
    const names = stars.map((star) => star.attributes('aria-label'))
    expect(names).toEqual([
      'No rating', 'Half a star', '1 star', '1.5 stars', '2 stars', '2.5 stars', '3 stars', '3.5 stars', '4 stars', '4.5 stars', '5 stars',
    ])
    const checked = () => stars.findIndex((star) => star.element.checked)
    expect(checked()).toBe(0)
    stars[3]!.element.click()
    await flushPromises()
    expect(checked()).toBe(3)
    stars[10]!.element.click()
    await flushPromises()
    expect(checked()).toBe(10)
    // Another click on the same half.
    stars[10]!.element.click()
    await flushPromises()
    expect(checked()).toBe(0)
    await overlay.submit()
    expect(overlay.sent().rating).toBeNull()
  })
})

describe('the switch between shelf and wishlist', () => {
  const choose = async (overlay: ReturnType<typeof open>, list: 'shelf' | 'wishlist') => {
    await overlay.page.get(`input[value="${list}"]`).setValue()
    await flushPromises()
  }
  const send = async (overlay: ReturnType<typeof open>) => {
    await overlay.page.get('form.book').trigger('submit')
    await flushPromises()
  }

  it('starts with the shelf, and hides the own details for the wishlist', async () => {
    const wish = { id: 5, title: 'Momo' }
    answers.add = () => Response.json(wish, { status: 201 })
    const overlay = open()
    await overlay.type('momo')
    await overlay.choose()
    expect(overlay.page.get<HTMLInputElement>('input[value="shelf"]').element.checked).toBe(true)
    await overlay.input('Your comment').setValue('Great.')
    await choose(overlay, 'wishlist')
    expect(overlay.page.text()).not.toMatch(/I own this book|Times read|Your rating|Your comment/)
    expect(overlay.button('Add to shelf')).toBeUndefined()
    expect(overlay.button('Add to wishlist')).toBeDefined()
    // What was typed in comes back.
    await choose(overlay, 'shelf')
    expect(overlay.input('Your comment').element.value).toBe('Great.')

    await choose(overlay, 'wishlist')
    await send(overlay)
    expect(fetchMock.mock.lastCall![0]).toBe('/api/wishlist')
    expect(overlay.sent()).toEqual({ title: 'Momo', author: 'Michael Ende', isbn: '9783522202107', pages: '304', googleId: null })
    expect(overlay.page.emitted('wished')).toEqual([[wish]])
    expect(overlay.page.emitted('added')).toBeUndefined()
  })

  it('is also there for a book that is typed in, and errors open the fields', async () => {
    answers.add = () => Response.json({ errors: { title: 'Enter a title.' } }, { status: 400 })
    const overlay = open()
    await overlay.click('Type it in')
    await choose(overlay, 'wishlist')
    await send(overlay)
    expect(overlay.errors()).toEqual(['Enter a title.'])
    answers.add = () => Response.json({ errors: { form: 'Your wishlist is full.' } }, { status: 409 })
    await send(overlay)
    expect(overlay.errors()).toEqual(['Your wishlist is full.'])
    // This is only about the wishlist.
    await choose(overlay, 'shelf')
    expect(overlay.errors()).toEqual([])
  })

  it('only leaves the wishlist when the shelf is full', async () => {
    const overlay = open({ isShelfFull: true })
    await overlay.type('momo')
    expect(overlay.errors()).toEqual([])
    await overlay.choose()
    expect(overlay.errors()).toEqual(['Your shelf is full.'])
    const button = overlay.button('Add to shelf')
    expect(button.element.disabled).toBe(true)
    // Below the button.
    expect(button.element.nextElementSibling!.textContent).toContain('Your shelf is full.')
    await choose(overlay, 'wishlist')
    expect(overlay.errors()).toEqual([])
    expect(overlay.button('Add to wishlist').element.disabled).toBe(false)
  })
})

describe('dragging a found book', () => {
  const rows = ({ page }: ReturnType<typeof open>) => page.findAllComponents(SwipeRow)
  const label = 'On your wishlist'

  it('puts it on the wishlist and takes it off, and the search stays as it is', async () => {
    answers.search = results([hailMary, momo])
    answers.add = () => Response.json({ id: 7 }, { status: 201 })
    const overlay = open()
    await overlay.type('momo')
    expect(rows(overlay).map((row) => row.text().includes(label))).toEqual([false, false])
    rows(overlay)[1]!.props('right')!.run()
    await flushPromises()
    expect(fetchMock.mock.lastCall![0]).toBe('/api/wishlist')
    expect(overlay.sent()).toEqual({ title: 'Momo', author: 'Michael Ende', isbn: '9783522202107', pages: '304', googleId: null })
    expect(rows(overlay).map((row) => row.text().includes(label))).toEqual([false, true])
    expect([overlay.title(), overlay.search.element.value, overlay.list().length]).toEqual(['Add a book', 'momo', 2])
    expect(overlay.page.emitted()).not.toHaveProperty('wished')
    // The link moves with the row.
    expect(rows(overlay)[0]!.find('a').exists()).toBe(true)

    rows(overlay)[1]!.props('left')!.run()
    await flushPromises()
    expect(fetchMock.mock.lastCall![0]).toBe('/api/wishlist/7')
    expect(overlay.page.text()).not.toContain(label)
  })

  it('shows what is wrong in the row until the next search', async () => {
    answers.add = () => Response.json({ errors: { form: 'Your wishlist is full.' } }, { status: 409 })
    const overlay = open()
    await overlay.type('momo')
    rows(overlay)[0]!.props('right')!.run()
    await flushPromises()
    expect(overlay.page.get('li [role="alert"]').text()).toBe('Your wishlist is full.')
    expect(overlay.page.text()).not.toContain(label)
    await overlay.type('momo ende')
    expect(overlay.errors()).toEqual([])
  })

  it('is over before the same book is added in the normal way', async () => {
    let finish = (_response: Response) => {}
    answers.add = () => new Promise((resolve) => (finish = resolve))
    const overlay = open()
    await overlay.type('momo')
    rows(overlay)[0]!.props('right')!.run()
    await overlay.choose()
    await overlay.page.get('input[value="wishlist"]').setValue()
    await overlay.page.get('form.book').trigger('submit')
    await flushPromises()
    const added = () => fetchMock.mock.calls.filter(([, options]) => options?.method === 'POST')
    expect(added()).toHaveLength(1)
    finish(Response.json({ id: 7 }, { status: 201 }))
    await flushPromises()
    expect(added()).toHaveLength(2)
  })
})
