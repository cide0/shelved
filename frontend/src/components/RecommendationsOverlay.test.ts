import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Suggestion } from '../../../shared/recommendations.ts'
import RecommendationsOverlay from './RecommendationsOverlay.vue'
import { addDialogs } from './testDialog.ts'

enableAutoUnmount(afterEach)

const book = (title: string, more: Partial<Suggestion> = {}): Suggestion => ({
  title,
  author: 'Michael Ende',
  isbn: '9783522202558',
  pages: 304,
  googleId: null,
  coverUrl: null,
  ...more,
})

let answers: Record<string, () => Response | Promise<Response>>
const json = (status: number, body: unknown) => () => Response.json(body, { status })
const fetchMock = vi.fn<typeof fetch>(async (path, options) => answers[`${options?.method ?? 'GET'} ${path}`]!())

beforeEach(() => {
  addDialogs()
  answers = {
    'GET /api/recommendations/for-you': json(200, { books: [book('Dune', { reason: 'Because you read “Momo”' })], hasRead: true }),
    'GET /api/recommendations/friends': json(200, {
      books: [book('Momo', { reason: 'In Jonas’s top 5' }), book('Emma')],
      hasFriends: true,
    }),
    'POST /api/wishlist': json(201, {}),
  }
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

async function open() {
  const page = mount(RecommendationsOverlay, { attachTo: document.body })
  await flushPromises()
  const section = (title: string) => page.findAll('section').find((section) => section.get('h3').text() === title)!
  const button = (label: string) =>
    page.findAll('button').find((button) => (button.attributes('aria-label') ?? button.text()) === label)
  return {
    page,
    section,
    button,
    names: (title: string) => section(title).findAll('li strong').map((name) => name.text()),
    click: async (label: string) => {
      button(label)!.element.focus()
      button(label)!.element.click()
      await flushPromises()
    },
  }
}

describe('for you', () => {
  it('shows similar books with the reason, and where they come from', async () => {
    const { page, names, section } = await open()
    expect(names('For you')).toEqual(['Dune'])
    expect(section('For you').text()).toContain('Because you read “Momo”')
    expect(page.get('a[href="https://hardcover.app"]').text()).toBe('Hardcover')
  })

  it('says why there are none', async () => {
    answers['GET /api/recommendations/for-you'] = json(200, { books: [], hasRead: false })
    expect((await open()).section('For you').text()).toContain('similar to those you have read will be here')
    answers['GET /api/recommendations/for-you'] = json(200, { books: [], hasRead: true })
    expect((await open()).section('For you').text()).toContain('no new books for you here yet')
  })

  it('does not hold up the friends, also when it fails', async () => {
    let finish = (_response: Response) => {}
    answers['GET /api/recommendations/for-you'] = () => new Promise((resolve) => (finish = resolve))
    const { section, names } = await open()
    expect(section('For you').text()).toContain('Looking for books…')
    expect(names('From friends')).toEqual(['Momo', 'Emma'])
    finish(Response.json({ errors: { form: 'Hardcover can’t be reached.' } }, { status: 503 }))
    await flushPromises()
    expect(section('For you').get('[role="alert"]').text()).toBe('Hardcover can’t be reached.')
    expect(names('From friends')).toEqual(['Momo', 'Emma'])
  })
})

describe('from friends', () => {
  it('shows the books with their author and the reason', async () => {
    const { names, section } = await open()
    expect(names('From friends')).toEqual(['Momo', 'Emma'])
    const [first] = section('From friends').findAll('li')
    expect(first!.text()).toContain('Michael Ende')
    expect(first!.text()).toContain('In Jonas’s top 5')
    expect(section('From friends').text()).not.toContain('Google')
  })

  it('names Google next to what comes from there', async () => {
    answers['GET /api/recommendations/friends'] = json(200, { books: [book('Momo', { googleId: '-Ff2DwAAQBAJ' })], hasFriends: true })
    const { section } = await open()
    expect(section('From friends').findAll('img[alt="Powered by Google"]')).toHaveLength(1)
    expect(section('From friends').get('li a').attributes('href')).toBe('https://books.google.com/books?id=-Ff2DwAAQBAJ')
  })

  it('shows a few books first, and the others with a click', async () => {
    const books = Array.from({ length: 9 }, (_, i) => book(`Book ${i}`))
    answers['GET /api/recommendations/friends'] = json(200, { books, hasFriends: true })
    const { names, click, button } = await open()
    expect(names('From friends')).toHaveLength(6)
    await click('Show more')
    expect(names('From friends')).toHaveLength(9)
    expect(button('Show more')).toBeUndefined()
    expect(document.activeElement!.getAttribute('aria-label')).toBe('Add “Book 6” to your wishlist')
  })

  it('leads to the friends when there are none', async () => {
    answers['GET /api/recommendations/friends'] = json(200, { books: [], hasFriends: false })
    const { page, section, click } = await open()
    expect(section('From friends').text()).toContain('Add friends to get recommendations from them.')
    await click('Add friends')
    expect(page.emitted('friends')).toHaveLength(1)
  })

  it('says when the friends have nothing new, and can try again after a problem', async () => {
    const working = answers['GET /api/recommendations/friends']!
    answers['GET /api/recommendations/friends'] = json(200, { books: [], hasFriends: true })
    expect((await open()).section('From friends').text()).toContain('no new books for you yet')
    answers['GET /api/recommendations/friends'] = json(500, {})
    const { section, click, names } = await open()
    expect(section('From friends').get('[role="alert"]').text()).toContain('Something went wrong')
    answers['GET /api/recommendations/friends'] = working
    await click('Try again')
    expect(names('From friends')).toEqual(['Momo', 'Emma'])
  })
})

describe('the wishlist button', () => {
  it('adds the book once and says so', async () => {
    const { click, button } = await open()
    await click('Add “Momo” to your wishlist')
    const call = fetchMock.mock.calls.find(([, options]) => options?.method === 'POST')!
    expect(JSON.parse(call[1]!.body as string)).toEqual({
      title: 'Momo',
      author: 'Michael Ende',
      isbn: '9783522202558',
      pages: '304',
      googleId: null,
    })
    expect(button('“Momo” is on your wishlist')!.text()).toBe('Added')
    await click('“Momo” is on your wishlist')
    expect(fetchMock.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1)
    expect(button('Add “Emma” to your wishlist')).toBeDefined()
  })

  it('shows why it did not work', async () => {
    answers['POST /api/wishlist'] = json(409, { errors: { form: 'Your wishlist is full.' } })
    const { page, click, button } = await open()
    await click('Add “Momo” to your wishlist')
    expect(page.get('li [role="alert"]').text()).toBe('Your wishlist is full.')
    expect(button('Add “Momo” to your wishlist')).toBeDefined()
  })
})

describe('genres', () => {
  const genre = (name: string, answer: () => Response | Promise<Response>) => (answers[`GET /api/recommendations/genres/${name}`] = answer)
  const asked = (name: string) => fetchMock.mock.calls.filter(([path]) => path === `/api/recommendations/genres/${name}`).length

  it('are buttons that show the books of one genre', async () => {
    genre('fantasy', json(200, { books: [book('Mort')] }))
    genre('science-fiction', json(200, { books: [] }))
    const { section, names, click, button } = await open()
    expect(section('Genres').findAll('button')).toHaveLength(16)
    expect(section('Genres').findAll('[aria-pressed=true], li, p')).toHaveLength(0)
    await click('Fantasy')
    expect(names('Genres')).toEqual(['Mort'])
    expect(button('Fantasy')!.attributes('aria-pressed')).toBe('true')
    await click('Science Fiction')
    expect(section('Genres').text()).toContain('no new books for you in this genre')
    expect(section('Genres').findAll('[aria-pressed=true]').map((one) => one.text())).toEqual(['Science Fiction'])
    await click('Fantasy')
    expect(names('Genres')).toEqual(['Mort'])
    expect(asked('fantasy')).toBe(1)
  })

  it('are not mixed up by quick clicks', async () => {
    let finish = (_response: Response) => {}
    genre('fantasy', () => new Promise((resolve) => (finish = resolve)))
    genre('horror', json(200, { books: [book('It')] }))
    const { section, names, click } = await open()
    await click('Fantasy')
    expect(section('Genres').text()).toContain('Looking for books…')
    await click('Horror')
    finish(Response.json({ books: [book('Mort')] }))
    await flushPromises()
    expect(names('Genres')).toEqual(['It'])
    await click('Fantasy')
    expect(names('Genres')).toEqual(['Mort'])
  })

  it('can be tried again after a problem', async () => {
    genre('fantasy', json(503, { errors: { form: 'Hardcover can’t be reached.' } }))
    const { section, names, click } = await open()
    await click('Fantasy')
    expect(section('Genres').get('[role="alert"]').text()).toBe('Hardcover can’t be reached.')
    genre('fantasy', json(200, { books: [book('Mort')] }))
    await click('Try again')
    expect(names('Genres')).toEqual(['Mort'])
  })

  it('show when a book was added in another section', async () => {
    genre('fantasy', json(200, { books: [book('Momo')] }))
    const { section, click } = await open()
    await click('Add “Momo” to your wishlist')
    await click('Fantasy')
    expect(section('Genres').get('li button').text()).toBe('Added')
  })
})
