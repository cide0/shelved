import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Book } from '../../../shared/books.ts'
import { emptyDesign } from '../../../shared/designs.ts'
import type { Suggestion, SuggestionDetails } from '../../../shared/recommendations.ts'
import { plainShelf } from '../../../shared/shelf.ts'
import { distantLoanNews } from '../borrowing.ts'
import { user } from '../session.ts'
import RecommendationsOverlay from './RecommendationsOverlay.vue'
import { letTimePass } from './testClock.ts'
import { addDialogs } from './testDialog.ts'

enableAutoUnmount(afterEach)

const book = (title: string, more: Partial<Suggestion> = {}): Suggestion => ({
  title,
  author: 'Michael Ende',
  isbn: '9783522202558',
  pages: 304,
  googleId: null,
  coverUrl: null,
  coverSize: null,
  colors: null,
  rating: null,
  ...more,
})

const nothing = { summary: null, summaryId: null, previewId: null }
const details = (more: Partial<SuggestionDetails> = {}): SuggestionDetails => ({
  coverUrl: null,
  coverSize: null,
  spineColor: '#7A5BD0',
  textColor: '#FFFFFF',
  atGoogle: nothing,
  atHardcover: null,
  ...more,
})

let answers: Record<string, () => Response | Promise<Response>>
const json = (status: number, body: unknown) => () => Response.json(body, { status })
const fetchMock = vi.fn<typeof fetch>(async (path, options) => {
  // What is asked about a book is not part of the name of the answer.
  const [address] = String(path).split('?')
  return answers[`${options?.method ?? 'GET'} ${address}`]!()
})

beforeEach(() => {
  addDialogs()
  letTimePass()
  user.value = { id: 7, username: 'Mira', picture: null, isAdmin: false, bookLanguage: 'en' }
  // Without animations, as if the user had asked for less motion.
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion') }))
  answers = {
    'GET /api/recommendations/for-you': json(200, { books: [book('Dune', { reason: 'Because you read “Momo”' })], hasRead: true }),
    'GET /api/recommendations/friends': json(200, {
      books: [book('Momo', { reason: 'In Jonas’s top 5' }), book('Emma')],
      hasFriends: true,
    }),
    'GET /api/recommendations/details': json(200, details()),
    'POST /api/wishlist': json(201, { id: 5 }),
  }
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function open() {
  const page = mount(RecommendationsOverlay, { attachTo: document.body })
  await flushPromises()
  const section = (title: string) => page.findAll('section').find((section) => section.get('h3').text() === title)!
  const button = (label: string) =>
    page.findAll('button').find((button) => (button.attributes('aria-label') ?? button.text()) === label)
  /** What is clicked to take a book out of the list. */
  const tile = (title: string) => page.findAll('li').find((item) => item.get('strong').text() === title)!
  return {
    page,
    section,
    button,
    tile,
    take: async (title: string) => {
      tile(title).get('button').element.focus()
      tile(title).get('button').element.click()
      await flushPromises()
    },
    names: (title: string) => section(title).findAll('li strong').map((name) => name.text()),
    click: async (label: string) => {
      button(label)!.element.focus()
      button(label)!.element.click()
      await flushPromises()
    },
  }
}

// The book is above everything else, and not inside the list.
const stage = () => document.querySelector<HTMLDialogElement>('dialog.stage')
const below = () => stage()!.querySelector('.below')!.textContent!
const onStage = (label: string) =>
  [...stage()!.querySelectorAll<HTMLElement>('button, [role="button"]')].find(
    (button) => (button.getAttribute('aria-label') ?? button.textContent!.trim()) === label,
  )
const click = async (label: string) => {
  onStage(label)!.click()
  await flushPromises()
}
const press = async (key: string) => {
  ;(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  await flushPromises()
}
const transform = () => stage()!.querySelector<HTMLElement>('.book')!.style.transform
const sent = (method: string) => fetchMock.mock.calls.filter(([, options]) => (options?.method ?? 'GET') === method)

describe('for you', () => {
  it('shows similar books with the reason, and where they come from', async () => {
    const { page, names, section } = await open()
    expect(names('For you')).toEqual(['Dune'])
    expect(section('For you').text()).toContain('Because you read “Momo”')
    expect(page.get('a[href="https://hardcover.app"]').text()).toBe('Hardcover')
  })

  it('shows what readers think of a book, if somebody has rated it', async () => {
    const books = [book('Dune', { rating: { average: 4, count: 7601 } }), book('Emma')]
    answers['GET /api/recommendations/for-you'] = json(200, { books, hasRead: true })
    const { tile } = await open()
    expect(tile('Dune').get('.rating .hidden').text()).toBe('4.0 of 5 stars at Hardcover')
    expect(tile('Emma').find('.rating').exists()).toBe(false)
  })

  it('shows a circle until the picture of a cover is there', async () => {
    answers['GET /api/recommendations/for-you'] = json(200, { books: [book('Dune', { coverUrl: '/dune.jpg' })], hasRead: true })
    const { tile } = await open()
    expect(tile('Dune').find('.cover .icon').exists()).toBe(true)
    await tile('Dune').get('img').trigger('load')
    expect(tile('Dune').find('.cover .icon').exists()).toBe(false)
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

  it('names Google above what comes from there, with the link next to the single book', async () => {
    answers['GET /api/recommendations/friends'] = json(200, { books: [book('Momo', { googleId: '-Ff2DwAAQBAJ' })], hasFriends: true })
    const { section, take } = await open()
    expect(section('From friends').findAll('img[alt="Powered by Google"]')).toHaveLength(1)
    expect(section('From friends').find('li a').exists()).toBe(false)
    await take('Momo')
    expect(stage()!.querySelector('.below a')!.getAttribute('href')).toBe('https://books.google.com/books?id=-Ff2DwAAQBAJ')
  })

  it('shows a few books first, and the others with a click', async () => {
    const books = Array.from({ length: 9 }, (_, i) => book(`Book ${i}`))
    answers['GET /api/recommendations/friends'] = json(200, { books, hasFriends: true })
    const { names, click, button } = await open()
    expect(names('From friends')).toHaveLength(6)
    await click('Show more')
    expect(names('From friends')).toHaveLength(9)
    expect(button('Show more')).toBeUndefined()
    expect(document.activeElement!.querySelector('strong')!.textContent).toBe('Book 6')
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

describe('a single book', () => {
  it('is shown from the outside and goes back to its tile', async () => {
    const { take, tile } = await open()
    await take('Dune')
    expect(stage()!.getAttribute('aria-label')).toBe('Dune by Michael Ende')
    expect(tile('Dune').get('.picture').classes()).toContain('taken')
    await press('Escape')
    expect(stage()).toBeNull()
    expect(tile('Dune').get('.picture').classes()).not.toContain('taken')
    expect(document.activeElement).toBe(tile('Dune').get('button').element)
  })

  it('can be turned and zoomed, but not opened', async () => {
    const { take } = await open()
    await take('Dune')
    const before = transform()
    expect(stage()!.querySelector('[role="button"]')).toBeNull()
    expect(below()).toContain('Drag to turn, scroll to zoom')
    expect(below()).not.toContain('open')
    stage()!.querySelector<HTMLElement>('.front')!.click()
    await press('Enter')
    await press(' ')
    expect(stage()!.querySelector('.half')).toBeNull()
    expect(transform()).toBe(before)
    await press('ArrowRight')
    expect(transform()).not.toBe(before)
    await press('+')
    expect(parseFloat(stage()!.style.perspective) / 2400).toBeCloseTo(1.5)
  })

  it('asks for nothing that only a book on a shelf has', async () => {
    const { take } = await open()
    fetchMock.mockClear()
    await take('Dune')
    expect(fetchMock.mock.calls.map(([path]) => path)).toEqual([
      '/api/recommendations/details?title=Dune&author=Michael+Ende&isbn=9783522202558',
    ])
    expect(onStage('Edit') ?? onStage('Change cover') ?? onStage('Request to borrow')).toBeUndefined()
  })

  it('has the summary from Google on its back, and the preview', async () => {
    const atGoogle = { summary: [{ text: 'Sand.' }], summaryId: 'abc', previewId: 'def' }
    answers['GET /api/recommendations/details'] = json(200, details({ atGoogle }))
    const { take } = await open()
    await take('Dune')
    const back = stage()!.querySelector('.back')!
    expect(back.querySelector('p')!.textContent).toBe('Sand.')
    expect(back.querySelector('a')!.getAttribute('href')).toContain('abc')
    expect(back.querySelector('img')!.alt).toBe('Powered by Google')
    stage()!.querySelector<HTMLElement>('button:has([alt="Google Preview"])')!.click()
    await flushPromises()
    expect(document.querySelector('iframe')!.srcdoc).toContain("'def'")
  })

  it('has the summary from Hardcover otherwise, without the logo of Google', async () => {
    const atHardcover = { summary: [{ text: 'Sand.' }], url: 'https://hardcover.app/books/dune' }
    answers['GET /api/recommendations/details'] = json(200, details({ atHardcover }))
    const { take } = await open()
    await take('Dune')
    const back = stage()!.querySelector('.back')!
    expect(back.querySelector('p')!.textContent).toBe('Sand.')
    expect(back.querySelector('a')!.getAttribute('href')).toBe('https://hardcover.app/books/dune')
    expect(back.querySelector('a')!.textContent!.trim()).toBe('Hardcover: Dune')
    expect(back.querySelector('img')).toBeNull()
  })

  it('works without the details too', async () => {
    answers['GET /api/recommendations/details'] = json(503, {})
    const { take } = await open()
    await take('Dune')
    expect(stage()!.querySelector('.back')!.textContent).toBe('')
    expect(stage()!.querySelector('[role="alert"]')).toBeNull()
    expect(onStage('Add to wishlist')).toBeDefined()
  })

  it('has the colors from the list at once, not those of another cover', async () => {
    const colors = { spineColor: '#BC2D2D', textColor: '#FFFFFF' }
    const books = [book('Dune', { coverUrl: 'https://assets.hardcover.app/dune.jpg', colors })]
    answers['GET /api/recommendations/for-you'] = json(200, { books, hasRead: true })
    let finish = (_response: Response) => {}
    answers['GET /api/recommendations/details'] = () => new Promise((resolve) => (finish = resolve))
    const { take } = await open()
    await take('Dune')
    const color = () => stage()!.style.getPropertyValue('--book')
    expect(color()).toBe('#BC2D2D')
    finish(Response.json(details({ coverUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg' })))
    await flushPromises()
    expect(color()).toBe('#BC2D2D')
  })

  it('stays as plain as in the list when there is no cover, and gets the colors of one that is found', async () => {
    const { take } = await open()
    await take('Dune')
    const color = () => stage()!.style.getPropertyValue('--book')
    expect(color()).toBe('var(--color-surface-hover)')
    await press('Escape')
    answers['GET /api/recommendations/details'] = json(200, details({ coverUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg' }))
    await take('Dune')
    expect(color()).toBe('#7A5BD0')
  })

  it('stays as it was turned when its cover is found later', async () => {
    let finish = (_response: Response) => {}
    answers['GET /api/recommendations/details'] = () => new Promise((resolve) => (finish = resolve))
    const { take } = await open()
    await take('Dune')
    await press('ArrowRight')
    const rotation = () => transform().slice(transform().indexOf('rotate3d'))
    const [turned, height] = [rotation(), stage()!.style.getPropertyValue('--height')]
    finish(Response.json(details({ coverSize: { width: 500, height: 500 } })))
    await flushPromises()
    expect(stage()!.style.getPropertyValue('--height')).not.toBe(height)
    expect(rotation()).toBe(turned)
  })

  describe('on its way', () => {
    interface Running {
      element: Element
      frames: Keyframe[]
      currentTime: number
      finish: () => void
    }
    let running: Running[] = []
    /** It only goes on when a test says so. */
    function animation(element: Element, frames: Keyframe[]) {
      let [finish, cancel] = [() => {}, () => {}]
      const finished = new Promise<void>((resolve, reject) => ([finish, cancel] = [resolve, reject]))
      finished.catch(() => {})
      const own = { element, frames, finished, finish, currentTime: 0, startTime: null, playbackRate: 1, cancel: () => {
        running = running.filter((other) => other !== own)
        cancel()
      } }
      running.push(own)
      return own
    }
    const arrive = async () => {
      running.forEach(({ finish }) => finish())
      await flushPromises()
    }
    const wayOf = (name: string) => running.find(({ element }) => element.matches(name))!

    beforeEach(() => {
      running = []
      vi.stubGlobal('matchMedia', () => ({ matches: false }))
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 100, 90, 135))
      Element.prototype.animate = function (frames) {
        return animation(this, frames as Keyframe[]) as unknown as Animation
      }
    })
    afterEach(() => Reflect.deleteProperty(Element.prototype, 'animate'))

    it('is moved by the browser alone, and then stands there without any animation', async () => {
      const { take } = await open()
      await take('Dune')
      const { frames } = wayOf('.book')
      expect(frames.at(0)!.transform).not.toBe(frames.at(-1)!.transform)
      expect(wayOf('.dark').frames.map(({ opacity }) => opacity)).toEqual(expect.arrayContaining([0, 1]))
      expect(stage()!.style.perspective).toBe('none')
      expect(stage()!.querySelector('.below')).toBeNull()
      await arrive()
      expect(running).toEqual([])
      const end = 'scale3d(0.86, 0.86, 0.86)'
      expect(frames.at(-1)!.transform).toContain(`translate3d(0px, -28px, 0) perspective(2400px) ${end}`)
      expect(transform()).toContain(`translate3d(0px, -28px, 0px) ${end}`)
      expect(stage()!.style.perspective).toBe('2400px')
      expect(stage()!.querySelector('.below')).not.toBeNull()
    })

    it('goes back the same way, from wherever it is', async () => {
      const { take } = await open()
      await take('Dune')
      const there = wayOf('.book').frames
      running.forEach((animation) => (animation.currentTime = 300))
      await press('Escape')
      expect(wayOf('.book')).toMatchObject({ frames: there, currentTime: 300, playbackRate: -1 })
      // Another try doesn't end it early.
      await press('Escape')
      expect(stage()).not.toBeNull()
      await arrive()
      expect(stage()).toBeNull()

      await take('Dune')
      await arrive()
      await press('Escape')
      expect(wayOf('.book')).toMatchObject({ frames: there, currentTime: 900, playbackRate: -1 })
      await arrive()
      expect(stage()).toBeNull()
      expect(running).toEqual([])
    })
  })

  it('has the rating with the number of readers', async () => {
    const books = [book('Dune', { rating: { average: 4.3, count: 7601 } })]
    answers['GET /api/recommendations/for-you'] = json(200, { books, hasRead: true })
    const { take } = await open()
    await take('Dune')
    expect(below()).toContain('4.3 · 7,601 readers at Hardcover')
  })
})

describe('the wishlist button', () => {
  it('adds the book once and says so, and the book leaves the list when it is closed', async () => {
    const { take, names, section } = await open()
    await take('Dune')
    await click('Add to wishlist')
    expect(JSON.parse(sent('POST')[0]![1]!.body as string)).toEqual({
      title: 'Dune',
      author: 'Michael Ende',
      isbn: '9783522202558',
      pages: '304',
      googleId: null,
    })
    // The second click of a double click.
    await click('Remove from wishlist')
    expect(sent('DELETE')).toHaveLength(0)
    expect(sent('POST')).toHaveLength(1)
    expect(names('For you')).toEqual(['Dune'])
    await press('Escape')
    expect(stage()).toBeNull()
    expect(names('For you')).toEqual([])
    expect(section('For you').text()).toContain('There are no new books for you here yet.')
    expect(names('From friends')).toEqual(['Momo', 'Emma'])
  })

  it('takes the book off the wishlist again, and it stays in the list then', async () => {
    let now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => (now += 1000))
    answers['DELETE /api/wishlist/5'] = json(500, { errors: { form: 'Something went wrong.' } })
    const { take, names } = await open()
    await take('Dune')
    await click('Add to wishlist')
    await click('Remove from wishlist')
    expect(stage()!.querySelector('[role="alert"]')!.textContent).toBe('Something went wrong.')
    answers['DELETE /api/wishlist/5'] = () => new Response(null, { status: 204 })
    await click('Remove from wishlist')
    expect(sent('DELETE').at(-1)![0]).toBe('/api/wishlist/5')
    expect(onStage('Add to wishlist')).toBeDefined()
    await press('Escape')
    expect(names('For you')).toEqual(['Dune'])
    await take('Dune')
    await click('Add to wishlist')
    expect(sent('POST')).toHaveLength(2)
  })

  it('lets the next book move up, which also gets the focus', async () => {
    const books = Array.from({ length: 8 }, (_, i) => book(`Book ${i + 1}`))
    answers['GET /api/recommendations/for-you'] = json(200, { books, hasRead: true })
    const { take, names, tile } = await open()
    await take('Book 2')
    await click('Add to wishlist')
    await press('Escape')
    expect(names('For you')).toEqual(['Book 1', 'Book 3', 'Book 4', 'Book 5', 'Book 6', 'Book 7'])
    expect(document.activeElement).toBe(tile('Book 3').get('button').element)
  })

  it('knows that a book is still being added after the whole window was closed and opened again', async () => {
    let finish = (_response: Response) => {}
    answers['POST /api/wishlist'] = () => new Promise((resolve) => (finish = resolve))
    const first = await open()
    await first.take('Dune')
    await click('Add to wishlist')
    first.page.unmount()
    const { take, names } = await open()
    await take('Dune')
    await click('Adding…')
    await press('Escape')
    expect(names('For you')).toEqual(['Dune'])
    finish(Response.json({ id: 5 }, { status: 201 }))
    await flushPromises()
    expect(sent('POST')).toHaveLength(1)
    expect(names('For you')).toEqual([])
  })

  it('shows a book again that was taken off the wishlist since', async () => {
    const first = await open()
    await first.take('Dune')
    await click('Add to wishlist')
    first.page.unmount()
    const { names, take } = await open()
    expect(names('For you')).toEqual(['Dune'])
    await take('Dune')
    expect(onStage('Add to wishlist')).toBeDefined()
  })

  it('shows why it did not work', async () => {
    answers['POST /api/wishlist'] = json(409, { errors: { form: 'Your wishlist is full.' } })
    const { take } = await open()
    await take('Dune')
    await click('Add to wishlist')
    expect(stage()!.querySelector('[role="alert"]')!.textContent).toBe('Your wishlist is full.')
    expect(onStage('Add to wishlist')).toBeDefined()
  })

  it('never adds a book twice when it is closed and opened again too early, also in another section', async () => {
    let finish = (_response: Response) => {}
    answers['POST /api/wishlist'] = () => new Promise((resolve) => (finish = resolve))
    answers['GET /api/recommendations/genres/fantasy'] = json(200, { books: [book('Dune')] })
    const { take, names, section, click: choose } = await open()
    await choose('Fantasy')
    await take('Dune')
    await click('Add to wishlist')
    await press('Escape')
    expect(names('For you')).toEqual(['Dune'])
    await take('Dune')
    await click('Adding…')
    await press('Escape')
    section('Genres').get('li button').element.dispatchEvent(new MouseEvent('click'))
    await flushPromises()
    await click('Adding…')
    expect(sent('POST')).toHaveLength(1)
    finish(Response.json({ id: 5 }, { status: 201 }))
    await flushPromises()
    expect(onStage('Remove from wishlist')).toBeDefined()
    // Only the open one is still there.
    expect(names('For you')).toEqual([])
    expect(names('Genres')).toEqual(['Dune'])
    await press('Escape')
    expect(names('Genres')).toEqual([])
  })

  it('still says what went wrong after the book was closed too early', async () => {
    let finish = (_response: Response) => {}
    answers['POST /api/wishlist'] = () => new Promise((resolve) => (finish = resolve))
    const { take } = await open()
    await take('Dune')
    await click('Add to wishlist')
    await press('Escape')
    finish(Response.json({ errors: { form: 'Your wishlist is full.' } }, { status: 409 }))
    await flushPromises()
    await take('Dune')
    expect(stage()!.querySelector('[role="alert"]')!.textContent).toBe('Your wishlist is full.')
    answers['POST /api/wishlist'] = json(201, { id: 5 })
    await click('Add to wishlist')
    expect(onStage('Remove from wishlist')).toBeDefined()
    expect(stage()!.querySelector('[role="alert"]')).toBeNull()
  })
})

describe('the book of a friend', () => {
  const jonas = { id: 8, username: 'Jonas', picture: null }
  const onShelf: Book = {
    ...book('Momo'),
    id: 31,
    owned: true,
    reading: null,
    timesRead: 1,
    rating: 5,
    comment: 'Lovely.',
    spineColor: '#7A5BD0',
    textColor: '#FFFFFF',
    height: 140,
    pose: null,
  }
  const visited = (books: Book[], available: number[] = [], isShelfFull = false) =>
    json(200, { owner: jonas, books, shelf: plainShelf, topBooks: [31], borrowing: { available, asked: [], isShelfFull } })

  beforeEach(() => {
    const books = [book('Momo', { onShelf: { owner: 8, book: 31 } }), book('Emma', { onShelf: { owner: 8, book: 32 } })]
    answers['GET /api/recommendations/friends'] = json(200, { books, hasFriends: true })
    answers['GET /api/shelves/8'] = visited([onShelf])
    answers['GET /api/books/31/entries'] = json(200, { quotes: [], notes: [] })
    answers['GET /api/books/31/ratings'] = json(200, [])
    answers['GET /api/books/31/google'] = json(200, nothing)
  })

  it('can be opened, as on their shelf', async () => {
    const { take } = await open()
    await take('Momo')
    expect(below()).toContain('click to open')
    expect(onStage('Edit') ?? onStage('Request to borrow')).toBeUndefined()
    expect(onStage('Add to wishlist')).toBeDefined()
    await click('Open Momo')
    expect(stage()!.textContent).toContain('Lovely.')
    await press('Escape')
    expect(stage()).toBeNull()
  })

  it('has its original cover and no foil, whatever the friend has put on it and is reading', async () => {
    // Every picture is there at once.
    vi.stubGlobal('Image', class {
      complete = true
      naturalWidth = 500
    })
    const design = { ...emptyDesign(), front: { base: '#112233', items: [] } }
    const coverUrl = 'https://covers.example/momo.jpg'
    const { take } = await open()
    for (const cover of [{ id: 1, pattern: 'plaid-cherry-1' }, { id: 2, design }]) {
      const worn: Book = { ...onShelf, coverUrl, coverSize: { width: 500, height: 500 }, reading: 'now', cover }
      answers['GET /api/shelves/8'] = visited([worn])
      await take('Momo')
      const looksNatural = () => {
        const { style } = stage()!
        expect(style.getPropertyValue('--book')).toBe('#7A5BD0')
        expect(style.getPropertyValue('--cover-width')).toBe(style.getPropertyValue('--height'))
        expect(stage()!.querySelector('.tint, .glowing')).toBeNull()
      }
      looksNatural()
      const front = stage()!.querySelector<HTMLElement>('.side.front .front')!
      expect(front.querySelector('img')!.getAttribute('src')).toBe(coverUrl)
      expect(front.style.backgroundImage).toBe('')
      await click('Open Momo')
      looksNatural()
      await press('Escape')
      expect(stage()).toBeNull()
    }
  })

  it('is as plain as in the list without an original cover', async () => {
    answers['GET /api/shelves/8'] = visited([{ ...onShelf, reading: 'now', cover: { id: 1, pattern: 'plaid-cherry-1' } }])
    const { take, tile } = await open()
    expect(tile('Momo').find('img').exists()).toBe(false)
    await take('Momo')
    expect(stage()!.style.getPropertyValue('--book')).toBe('var(--color-surface-hover)')
    expect(stage()!.querySelector('.side.front .front')!.textContent).toBe('MomoMichael Ende')
    expect(stage()!.querySelector('.tint, .glowing')).toBeNull()
  })

  it('can be requested if it can be borrowed, and the request taken back', async () => {
    answers['GET /api/shelves/8'] = visited([onShelf], [31])
    answers['PUT /api/borrowing/books/31'] = answers['DELETE /api/borrowing/books/31'] = () => new Response(null, { status: 204 })
    // A click right after another one does nothing.
    let now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => (now += 1000))
    const { take, names } = await open()
    await take('Momo')
    await click('Request to borrow')
    expect(sent('PUT').map(([path]) => path)).toEqual(['/api/borrowing/books/31'])
    expect(names('From friends')).toEqual(['Momo', 'Emma'])
    await click('Take back request')
    expect(sent('DELETE').map(([path]) => path)).toEqual(['/api/borrowing/books/31'])
    expect(onStage('Request to borrow')).toBeDefined()
    await press('Escape')
    expect(names('From friends')).toEqual(['Momo', 'Emma'])
    await take('Momo')
    await click('Request to borrow')
    await press('Escape')
    expect(names('From friends')).toEqual(['Emma'])
  })

  it('tells the shelf behind it about a request, also if the answer comes after the book was closed', async () => {
    answers['GET /api/shelves/8'] = visited([onShelf], [31])
    let finish = (_response: Response) => {}
    answers['PUT /api/borrowing/books/31'] = () => new Promise((resolve) => (finish = resolve))
    const { take, names } = await open()
    const before = distantLoanNews.value
    await take('Momo')
    await click('Request to borrow')
    await press('Escape')
    expect(distantLoanNews.value).toBe(before)
    finish(new Response(null, { status: 204 }))
    await flushPromises()
    expect(distantLoanNews.value).toBe(before + 1)
    expect(names('From friends')).toEqual(['Emma'])
  })

  it('can’t be requested while the own shelf is full', async () => {
    answers['GET /api/shelves/8'] = visited([onShelf], [31], true)
    const { take } = await open()
    await take('Momo')
    expect((onStage('Request to borrow') as HTMLButtonElement).disabled).toBe(true)
    expect(stage()!.querySelector('.below [role="alert"]')!.textContent).toBe('Your shelf is full.')
  })

  it('does not open any more after the recommendations were closed', async () => {
    let finish = (_response: Response) => {}
    answers['GET /api/shelves/8'] = () => new Promise((resolve) => (finish = resolve))
    const { page, take } = await open()
    await take('Momo')
    page.unmount()
    finish(visited([onShelf])())
    await flushPromises()
    expect(stage()).toBeNull()
  })

  it('is loaded once, however often it is clicked, and shows that', async () => {
    let finish = (_response: Response) => {}
    answers['GET /api/shelves/8'] = () => new Promise((resolve) => (finish = resolve))
    const { take, tile } = await open()
    await take('Momo')
    await take('Momo')
    expect(tile('Momo').get('button').attributes('aria-busy')).toBe('true')
    expect(tile('Momo').find('.picture > .icon').exists()).toBe(true)
    expect(fetchMock.mock.calls.filter(([path]) => path === '/api/shelves/8')).toHaveLength(1)
    finish(visited([onShelf])())
    await flushPromises()
    expect(stage()!.getAttribute('aria-label')).toBe('Momo by Michael Ende')
    expect(tile('Momo').get('button').attributes('aria-busy')).toBe('false')
  })

  it('does not open any more if another one was clicked in the meantime', async () => {
    let finish = (_response: Response) => {}
    answers['GET /api/shelves/8'] = () => new Promise((resolve) => (finish = resolve))
    const { take } = await open()
    await take('Momo')
    await take('Dune')
    finish(visited([onShelf])())
    await flushPromises()
    expect(document.querySelectorAll('dialog.stage')).toHaveLength(1)
    expect(stage()!.getAttribute('aria-label')).toBe('Dune by Michael Ende')
  })

  it('says so when it is gone, or can’t be loaded', async () => {
    const { take, tile } = await open()
    await take('Emma')
    expect(stage()).toBeNull()
    expect(tile('Emma').get('[role="alert"]').text()).toBe('This book isn’t on your friend’s shelf any more.')
    answers['GET /api/shelves/8'] = json(404, { errors: { shelf: 'There is no shelf here.' } })
    await take('Momo')
    expect(tile('Momo').get('[role="alert"]').text()).toBe('This book isn’t on your friend’s shelf any more.')
    answers['GET /api/shelves/8'] = json(500, {})
    await take('Momo')
    expect(tile('Momo').get('[role="alert"]').text()).toContain('Something went wrong')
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

  it('leave out a book that was added in another section', async () => {
    genre('fantasy', json(200, { books: [book('Dune'), book('Mort')] }))
    const { names, take, click: choose } = await open()
    await take('Dune')
    await click('Add to wishlist')
    await press('Escape')
    await choose('Fantasy')
    expect(names('Genres')).toEqual(['Mort'])
  })
})

describe('moods', () => {
  it('are buttons below the genres that show the books with one mood', async () => {
    answers['GET /api/recommendations/genres/fantasy'] = json(200, { books: [book('Mort')] })
    answers['GET /api/recommendations/moods/funny'] = json(200, { books: [book('Emma')] })
    answers['GET /api/recommendations/moods/sad'] = json(200, { books: [] })
    const { page, section, names, click, button } = await open()
    expect(page.findAll('h3').map((one) => one.text())).toEqual(['For you', 'From friends', 'Genres', 'Moods'])
    expect(section('Moods').findAll('button')).toHaveLength(14)
    expect(section('Moods').findAll('[aria-pressed=true], li, p')).toHaveLength(0)
    await click('Fantasy')
    await click('Funny')
    expect(names('Moods')).toEqual(['Emma'])
    expect(names('Genres')).toEqual(['Mort'])
    expect(button('Funny')!.attributes('aria-pressed')).toBe('true')
    expect(button('Fantasy')!.attributes('aria-pressed')).toBe('true')
    await click('Sad')
    expect(section('Moods').text()).toContain('no new books for you with this mood')
    expect(section('Moods').findAll('[aria-pressed=true]').map((one) => one.text())).toEqual(['Sad'])
  })
})
