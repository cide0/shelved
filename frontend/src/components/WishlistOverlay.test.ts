import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Gift, Wish } from '../../../shared/wishes.ts'
import { roomCheck } from '../room.ts'
import { user } from '../session.ts'
import { letTimePass } from './testClock.ts'
import { addDialogs } from './testDialog.ts'
import WishlistOverlay from './WishlistOverlay.vue'

enableAutoUnmount(afterEach)

const wish = (id: number, title: string, more: Partial<Wish> = {}): Wish => ({
  id,
  title,
  author: 'Michael Ende',
  pages: 304,
  coverUrl: null,
  googleId: null,
  amazon: `https://www.amazon.de/s?k=${id}`,
  thalia: `https://www.thalia.de/suche?sq=${id}`,
  ...more,
})

let answers: Record<string, () => Response | Promise<Response>>
const json = (status: number, body: unknown) => () => Response.json(body, { status })
const fetchMock = vi.fn<typeof fetch>(async (path, options) => answers[`${options?.method ?? 'GET'} ${path}`]!())

beforeEach(() => {
  letTimePass()
  addDialogs()
  answers = {
    'GET /api/wishlist': json(200, [wish(3, 'Momo'), wish(2, 'Emma'), wish(1, 'Faust')]),
    'GET /api/shelves/8/wishlist': json(200, [{ ...wish(9, 'Dune'), gift: null }]),
    'DELETE /api/wishlist/2': () => new Response(null, { status: 204 }),
    'POST /api/wishlist/2/shelf': json(201, { id: 72 }),
    'POST /api/wishlist/3/shelf': json(201, { id: 73 }),
  }
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const anna = { id: 8, username: 'anna', picture: null }

async function open(props = {}, provide = {}) {
  const page = mount(WishlistOverlay, { attachTo: document.body, props, global: { provide } })
  await flushPromises()
  const button = (label: string) =>
    page.findAll('button').find((button) => (button.attributes('aria-label') ?? button.text()) === label)!
  const click = async (label: string) => {
    button(label).element.focus()
    button(label).element.click()
    await flushPromises()
  }
  return {
    page,
    button,
    click,
    /** With the dots of a book. */
    choose: async (title: string, entry: string) => {
      await click(dots(title))
      await click(entry)
    },
    title: () => page.get('h2').text(),
    names: () => page.findAll('li strong').map((name) => name.text()),
    errors: () => page.findAll('[role="alert"]').map((error) => error.text()),
    focused: () => document.activeElement!.getAttribute('aria-label') ?? document.activeElement!.textContent.trim(),
    listIsHidden: () => page.get('ul').element.parentElement!.style.display === 'none',
  }
}
const edit = (title: string) => `Edit the links of “${title}”`
const dots = (title: string) => `More for “${title}”`
const posts = () => fetchMock.mock.calls.flatMap(([path, options]) => (options?.method === 'POST' ? [path] : []))

describe('the list', () => {
  it('shows each book with its links, which open safely in a new tab', async () => {
    answers['GET /api/wishlist'] = json(200, [wish(3, 'Momo'), wish(2, 'Emma', { pages: 1 }), wish(1, 'Faust', { pages: null })])
    const { page, title, names } = await open()
    expect(title()).toBe('Wishlist')
    expect(names()).toEqual(['Momo', 'Emma', 'Faust'])
    const [first, second, third] = page.findAll('li')
    expect(first!.text()).toContain('Michael Ende')
    expect(first!.text()).toContain('304 pages')
    expect(second!.text()).toMatch(/1 page(?!s)/)
    expect(third!.text()).not.toContain('page')
    const links = first!.findAll('a')
    expect(links.map((link) => link.text())).toEqual(['Amazon: Momo', 'Thalia: Momo'])
    expect(links.map((link) => link.attributes('href'))).toEqual([wish(3, '').amazon, wish(3, '').thalia])
    for (const link of links) {
      expect(link.attributes()).toMatchObject({ target: '_blank', rel: 'noopener noreferrer' })
    }
    expect(page.text()).not.toContain('Google')
    expect(page.find('img[alt="Powered by Google"]').exists()).toBe(false)
  })

  it('names Google once and links to each book from there', async () => {
    answers['GET /api/wishlist'] = json(200, [wish(3, 'Momo', { googleId: '-Ff2DwAAQBAJ' }), wish(2, 'Emma', { googleId: 'XvApAQAAMAAJ' })])
    const { page } = await open()
    expect(page.findAll('img[alt="Powered by Google"]')).toHaveLength(1)
    expect(page.findAll('.facts a').map((link) => link.attributes('href'))).toEqual([
      'https://books.google.com/books?id=-Ff2DwAAQBAJ',
      'https://books.google.com/books?id=XvApAQAAMAAJ',
    ])
  })

  it('of a friend only has the dots and what a click on a book does', async () => {
    const { page, title, names } = await open({ friend: anna })
    expect(title()).toBe('anna’s wishlist')
    expect(names()).toEqual(['Dune'])
    expect(page.findAll('li button').map((button) => button.attributes('aria-label'))).toEqual(['Look at “Dune”', dots('Dune')])
    expect(page.findAll('li a')).toHaveLength(2)
  })

  it('says when it is empty, and what is wrong', async () => {
    answers['GET /api/wishlist'] = json(200, [])
    answers['GET /api/shelves/8/wishlist'] = json(200, [])
    const status = ({ page }: Awaited<ReturnType<typeof open>>) =>
      page.findAll('[role="status"]').map((text) => text.text()).join('')
    expect(status(await open())).toBe('No books here yet. Add one with the plus button and choose “Wishlist”.')
    expect(status(await open({ friend: anna }))).toBe('anna has no books here yet.')
    answers['GET /api/shelves/8/wishlist'] = json(404, { errors: { shelf: 'You can only visit the shelves of your friends.' } })
    const closed = await open({ friend: anna })
    expect([status(closed), closed.errors()]).toEqual(['', ['You can only visit the shelves of your friends.']])
    answers['GET /api/wishlist'] = () => Promise.reject(new TypeError('Failed to fetch'))
    expect((await open()).errors()).toEqual(['Something went wrong. Try again in a moment.'])
  })

  it('reads out which book is new', async () => {
    const { page } = await open({ added: wish(3, 'Momo') })
    expect(page.text()).toContain('“Momo” is on your wishlist now.')
  })
})

describe('a book on the wishlist of a friend', () => {
  const look = 'Look at “Dune”'
  const stage = () => document.querySelector<HTMLDialogElement>('dialog.stage')
  const wishButton = () => stage()!.querySelector<HTMLElement>('.wish button')!
  const press = async (key: string) => {
    ;(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    await flushPromises()
  }
  const sent = (method: string) => fetchMock.mock.calls.filter(([, options]) => (options?.method ?? 'GET') === method)
  const details = (isbn = '') => `GET /api/recommendations/details?title=Dune&author=Michael+Ende${isbn}`

  beforeEach(() => {
    user.value = { id: 7, username: 'Mira', picture: null, isAdmin: false, bookLanguage: 'en' }
    // Without animations, as if the user had asked for less motion.
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion') }))
    answers[details()] = json(503, {})
    answers['POST /api/wishlist'] = json(201, { id: 5 })
  })

  it('is taken out of its row, can only be turned, and goes back there', async () => {
    const { page, click, focused, title } = await open({ friend: anna })
    await click(look)
    expect(stage()!.getAttribute('aria-label')).toBe('Dune by Michael Ende')
    expect(page.get('li .cover').classes()).toContain('taken')
    expect(stage()!.querySelector('[role="button"]')).toBeNull()
    const transform = () => stage()!.querySelector<HTMLElement>('.book')!.style.transform
    const before = transform()
    await press('Enter')
    expect(stage()!.querySelector('.half')).toBeNull()
    await press('ArrowRight')
    expect(transform()).not.toBe(before)
    await press('Escape')
    expect(stage()).toBeNull()
    expect(page.get('li .cover').classes()).not.toContain('taken')
    expect(title()).toBe('anna’s wishlist')
    expect(page.emitted('close')).toBeUndefined()
    expect(focused()).toBe(look)
  })

  it('can be put on the own wishlist, also with the ISBN if its link has one', async () => {
    const thalia = 'https://www.thalia.de/shop/home/suchartikel/EAN9783453317178'
    answers['GET /api/shelves/8/wishlist'] = json(200, [wish(9, 'Dune', { thalia })])
    answers[details('&isbn=9783453317178')] = json(503, {})
    const { click } = await open({ friend: anna })
    await click(look)
    expect(wishButton().textContent!.trim()).toBe('Add to wishlist')
    wishButton().click()
    await flushPromises()
    expect(JSON.parse(sent('POST')[0]![1]!.body as string)).toEqual({
      title: 'Dune',
      author: 'Michael Ende',
      isbn: '9783453317178',
      pages: '304',
      googleId: null,
    })
    expect(wishButton().textContent!.trim()).toBe('Remove from wishlist')
  })

  it('can be taken off the own wishlist if it was already there', async () => {
    answers['GET /api/wishlist'] = json(200, [wish(2, 'Dune')])
    answers['DELETE /api/wishlist/2'] = () => new Response(null, { status: 204 })
    const { click } = await open({ friend: anna })
    await click(look)
    expect(wishButton().textContent!.trim()).toBe('Remove from wishlist')
    wishButton().click()
    await flushPromises()
    expect(sent('DELETE').map(([path]) => path)).toEqual(['/api/wishlist/2'])
    expect(wishButton().textContent!.trim()).toBe('Add to wishlist')
  })

  it('keeps what the user has clicked while the own wishlist is still loading', async () => {
    let finish = (_response: Response) => {}
    answers['GET /api/wishlist'] = () => new Promise((resolve) => (finish = resolve))
    const { click } = await open({ friend: anna })
    await click(look)
    wishButton().click()
    await flushPromises()
    finish(Response.json([wish(2, 'Dune')]))
    await flushPromises()
    let now = performance.now()
    vi.spyOn(performance, 'now').mockImplementation(() => (now += 1000))
    answers['DELETE /api/wishlist/5'] = () => new Response(null, { status: 204 })
    wishButton().click()
    await flushPromises()
    expect(sent('DELETE').map(([path]) => path)).toEqual(['/api/wishlist/5'])
  })
})

describe('the covers', () => {
  const covers = [
    'https://covers.openlibrary.org/b/id/1-L.jpg',
    'https://books.google.com/books/content?id=XvApAQAAMAAJ',
  ]

  it('turn a circle until the picture is there, in the list and next to the links', async () => {
    for (const coverUrl of covers) {
      answers['GET /api/wishlist'] = json(200, [wish(2, 'Emma', { coverUrl })])
      const { page, click } = await open()
      const check = async (place: string) => {
        const cover = page.get(`${place} .cover`)
        expect(cover.find('.icon').exists()).toBe(true)
        expect(cover.find('span').exists()).toBe(false)
        await cover.get('img').trigger('load')
        expect(cover.find('.icon').exists()).toBe(false)
        expect(cover.get('img').classes()).not.toContain('waiting')
      }
      await check('li')
      await click(edit('Emma'))
      await check('form')
    }
  })

  it('show the title if the picture is broken or there is none', async () => {
    answers['GET /api/wishlist'] = json(200, [wish(2, 'Emma', { coverUrl: covers[0]! }), wish(1, 'Faust')])
    const { page } = await open()
    const [broken, none] = page.findAll('li .cover')
    expect(none!.find('.icon').exists()).toBe(false)
    expect(none!.get('span').text()).toBe('Faust')
    await broken!.get('img').trigger('error')
    expect(broken!.find('.icon').exists()).toBe(false)
    expect(broken!.find('img').exists()).toBe(false)
    expect(broken!.get('span').text()).toBe('Emma')
  })
})

describe('the menu of a book', () => {
  it('has the same dots as the list of all books, and gives the focus back to them', async () => {
    const { page, button, click, focused } = await open()
    await click(dots('Emma'))
    expect(button(dots('Emma')).attributes('aria-expanded')).toBe('true')
    const menu = page.findAll('dialog')[1]!
    expect(menu.get('h2').text()).toBe('Emma')
    expect(menu.findAll('button:not([aria-label])').map((entry) => entry.text())).toEqual([
      'Add to shelf',
      'Edit',
      'Remove from wishlist',
    ])
    await menu.trigger('cancel')
    expect(page.findAll('dialog')).toHaveLength(1)
    expect(focused()).toBe(dots('Emma'))
  })

  it('opens the links', async () => {
    const { choose, click, title, focused } = await open()
    await choose('Emma', 'Edit')
    expect(title()).toBe('Edit links')
    expect(focused()).toBe('Edit links')
    await click('Back')
    expect(focused()).toBe(edit('Emma'))
  })

  it('asks before it removes a book, and leads back to its entries', async () => {
    const { page, choose, click, focused, names } = await open()
    await choose('Emma', 'Remove from wishlist')
    const menu = page.findAll('dialog')[1]!
    expect(menu.text()).toContain('Remove this book?')
    expect(focused()).toBe('Cancel')
    await click('Cancel')
    expect(menu.text()).not.toContain('Remove this book?')
    expect(focused()).toBe('Remove from wishlist')
    // The next menu starts with its entries again.
    await click('Remove from wishlist')
    await menu.trigger('cancel')
    await click(dots('Emma'))
    expect(page.text()).not.toContain('Remove this book?')
    expect(names()).toHaveLength(3)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('removes the book, and the focus goes on in the next row', async () => {
    const { choose, click, focused, names } = await open()
    await choose('Emma', 'Remove from wishlist')
    await click('Remove')
    expect(names()).toEqual(['Momo', 'Faust'])
    expect(focused()).toBe(dots('Faust'))
  })

  it('says in the row why the book could not be removed, until its menu opens again', async () => {
    answers['DELETE /api/wishlist/2'] = json(404, { errors: { form: 'This book is no longer on your wishlist.' } })
    const { page, choose, click, errors, focused } = await open()
    await choose('Emma', 'Remove from wishlist')
    await click('Remove')
    expect(page.findAll('li')[1]!.get('[role="alert"]').text()).toBe('This book is no longer on your wishlist.')
    expect(focused()).toBe(dots('Emma'))
    await click(dots('Emma'))
    expect(errors()).toEqual([])
  })

  it('does not let its double click reach the question, or the row behind it', async () => {
    const { page, button, choose, click, names, title } = await open()
    const clickAgain = async (element: Element) => {
      element.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
      await flushPromises()
    }
    await choose('Emma', 'Remove from wishlist')
    await clickAgain(button('Remove').element)
    expect(names()).toHaveLength(3)
    await click('Remove')
    await clickAgain(page.get('li .open').element)
    expect([names(), title()]).toEqual([['Momo', 'Faust'], 'Wishlist'])
  })
})

describe('getting a book for a friend', () => {
  const entry = 'I’m getting this'
  const put = 'PUT /api/shelves/8/wishlist/9/gift'
  const takeBack = 'DELETE /api/shelves/8/wishlist/9/gift'
  const listWith = (gift: Gift | null) => json(200, [{ ...wish(9, 'Dune'), gift }, { ...wish(8, 'Emma'), gift: null }])

  /** The own functions of these tests, for the menu of “Dune”. */
  async function openFriend(gift: Gift | null = null) {
    answers['GET /api/shelves/8/wishlist'] = listWith(gift)
    const opened = await open({ friend: anna })
    const { page, click } = opened
    const box = () => page.get('[role="checkbox"]')
    return {
      ...opened,
      box,
      mark: async () => {
        await click(dots('Dune'))
        ;(box().element as HTMLElement).focus()
        ;(box().element as HTMLElement).click()
        await flushPromises()
      },
      labels: () => page.findAll('li .label').map((label) => label.text()),
      news: () => page.get('p.hidden[role="status"]').text(),
    }
  }

  beforeEach(() => {
    answers[put] = answers[takeBack] = () => new Response(null, { status: 204 })
  })

  it('is a check box in the menu, which says that the friend can’t see it', async () => {
    const { page, click, box, mark, labels, news, focused } = await openFriend()
    expect(labels()).toEqual([])
    await click(dots('Dune'))
    const menu = page.findAll('dialog')[1]!
    expect(menu.findAll('button:not([aria-label])')).toHaveLength(1)
    expect(box().text()).toBe(`${entry} anna can’t see this`)
    expect(box().attributes('aria-checked')).toBe('false')
    await menu.trigger('cancel')

    await mark()
    expect(labels()).toEqual(['You’re getting this'])
    expect(news()).toBe('You’re getting “Dune”.')
    expect(focused()).toBe(dots('Dune'))
    await click(dots('Dune'))
    expect(box().attributes('aria-checked')).toBe('true')
    await page.findAll('dialog')[1]!.trigger('cancel')

    await mark()
    expect(labels()).toEqual([])
    expect(news()).toBe('You’re no longer getting “Dune”.')
    expect(fetchMock.mock.calls.flatMap(([path, options]) => (options?.method ? [`${options.method} ${path}`] : []))).toEqual([put, takeBack])
  })

  it('is not possible if somebody else does it, whose name is only there if the user knows them', async () => {
    for (const [by, text] of [['jonas', 'jonas is getting this'], [null, 'Another friend is getting this']] as const) {
      const { page, box, mark, labels } = await openFriend({ mine: false, by })
      expect(labels()).toEqual([text])
      await mark()
      expect(box().text()).toBe(`${entry} ${text}`)
      expect(box().attributes()).toMatchObject({ 'aria-disabled': 'true', 'aria-checked': 'false' })
      page.unmount()
    }
    expect(fetchMock.mock.calls.filter(([, options]) => options?.method)).toEqual([])
  })

  it('shows who was faster', async () => {
    const error = 'Somebody else is already getting this book.'
    const { mark, labels, errors, focused } = await openFriend()
    answers[put] = json(409, { errors: { form: error } })
    answers['GET /api/shelves/8/wishlist'] = listWith({ mine: false, by: 'jonas' })
    await mark()
    expect(errors()).toEqual([error])
    expect(labels()).toEqual(['jonas is getting this'])
    expect(focused()).toBe(dots('Dune'))
  })

  it('takes a book off the list that is no longer there', async () => {
    const { mark, names, news, focused } = await openFriend()
    answers[put] = json(404, { errors: { form: 'This book is no longer on the wishlist.' } })
    answers['GET /api/shelves/8/wishlist'] = json(200, [{ ...wish(8, 'Emma'), gift: null }])
    await mark()
    expect(names()).toEqual(['Emma'])
    expect(news()).toBe('“Dune” is no longer on this wishlist.')
    expect(focused()).toBe(dots('Emma'))
  })

  it('says below the row if it did not work, until the menu opens again', async () => {
    const { page, click, mark, labels, names, errors } = await openFriend()
    const shelf = 'You can only visit the shelves of your friends.'
    answers[put] = answers['GET /api/shelves/8/wishlist'] = json(404, { errors: { shelf } })
    await mark()
    expect(page.findAll('li')[0]!.get('[role="alert"]').text()).toBe(shelf)
    expect([labels(), names()]).toEqual([[], ['Dune', 'Emma']])
    await click(dots('Dune'))
    expect(errors()).toEqual([])
  })

  it('is nowhere on the own wishlist', async () => {
    const { page, click } = await open()
    await click(dots('Momo'))
    expect(page.find('[role="checkbox"]').exists()).toBe(false)
    expect(page.find('li .label').exists()).toBe(false)
  })
})

describe('dragging a row on a phone', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    Element.prototype.setPointerCapture = vi.fn()
  })
  afterEach(() => void Reflect.deleteProperty(Element.prototype, 'setPointerCapture'))

  /** From its link to Amazon, and with the click that the browser may send afterwards. */
  async function drag(page: Awaited<ReturnType<typeof open>>['page'], row: number, way: number) {
    const link = page.findAll('li')[row]!.get('.links a').element
    const finger = (name: string, clientX: number) =>
      link.dispatchEvent(new PointerEvent(name, { bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX }))
    finger('pointerdown', 0)
    finger('pointermove', Math.sign(way) * 10)
    finger('pointermove', way)
    await flushPromises()
    const field = page.find('.field')
    const text = field.exists() ? field.text() : undefined
    finger('pointerup', way)
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })
    link.dispatchEvent(click)
    await flushPromises()
    return { text, isOpened: !click.defaultPrevented }
  }

  it('to the right puts the book on the shelf, and to the left removes it', async () => {
    const { page, names, title } = await open()
    expect(await drag(page, 1, 120)).toEqual({ text: 'Add to shelf', isOpened: false })
    expect(page.emitted('shelved')).toEqual([[{ id: 72 }]])
    expect(names()).toEqual(['Momo', 'Faust'])
    answers['DELETE /api/wishlist/1'] = () => new Response(null, { status: 204 })
    expect(await drag(page, 1, -120)).toEqual({ text: 'Remove', isOpened: false })
    expect([names(), title()]).toEqual([['Momo'], 'Wishlist'])
  })

  it('does nothing if it is let go too early', async () => {
    const { page, names } = await open()
    await drag(page, 1, 60)
    expect(names()).toHaveLength(3)
    expect(posts()).toEqual([])
  })

  it('of a friend to the right marks the book as a gift, and to the left takes that back', async () => {
    answers['PUT /api/shelves/8/wishlist/9/gift'] = answers['DELETE /api/shelves/8/wishlist/9/gift'] = () =>
      new Response(null, { status: 204 })
    const { page, names } = await open({ friend: anna })
    const label = () => page.find('li .label')
    expect((await drag(page, 0, -120)).text).toBeUndefined()
    expect(await drag(page, 0, 120)).toEqual({ text: 'Getting it', isOpened: false })
    expect(label().text()).toBe('You’re getting this')
    expect((await drag(page, 0, 120)).text).toBeUndefined()
    expect(await drag(page, 0, -120)).toEqual({ text: 'Not getting it', isOpened: false })
    expect(label().exists()).toBe(false)
    expect(names()).toEqual(['Dune'])
  })

  it('of a friend does nothing if somebody else is getting the book', async () => {
    answers['GET /api/shelves/8/wishlist'] = json(200, [{ ...wish(9, 'Dune'), gift: { mine: false, by: null } }])
    const { page } = await open({ friend: anna })
    for (const way of [120, -120]) expect((await drag(page, 0, way)).text).toBeUndefined()
    expect(fetchMock.mock.calls.filter(([, options]) => options?.method)).toEqual([])
  })
})

describe('putting a book on the shelf', () => {
  it('hands it over and stays open, with the focus in the next row', async () => {
    const { page, choose, focused, names } = await open()
    await choose('Emma', 'Add to shelf')
    expect(page.emitted('shelved')).toEqual([[{ id: 72 }]])
    expect(page.emitted('close')).toBeUndefined()
    expect(names()).toEqual(['Momo', 'Faust'])
    expect(focused()).toBe(dots('Faust'))
    expect(page.text()).toContain('“Emma” is on your shelf now.')
  })

  it('sends several one after the other, each only once, and checks the room again for each', async () => {
    let finish = (_response: Response) => {}
    answers['POST /api/wishlist/2/shelf'] = () => new Promise((resolve) => (finish = resolve))
    const forNew = vi.fn(async () => undefined)
    const { page, choose, names, focused } = await open({}, { [roomCheck as symbol]: { forNew } })
    await choose('Emma', 'Add to shelf')
    await choose('Emma', 'Add to shelf')
    await choose('Momo', 'Add to shelf')
    expect(posts()).toEqual(['/api/wishlist/2/shelf'])
    expect(forNew).toHaveBeenCalledTimes(1)
    expect(names()).toHaveLength(3)
    finish(Response.json({ id: 72 }, { status: 201 }))
    await flushPromises()
    expect(posts()).toEqual(['/api/wishlist/2/shelf', '/api/wishlist/3/shelf'])
    expect(forNew).toHaveBeenCalledTimes(2)
    expect(page.emitted('shelved')).toEqual([[{ id: 72 }], [{ id: 73 }]])
    expect(names()).toEqual(['Faust'])
    expect(focused()).toBe(dots('Faust'))
  })

  it('leaves the focus where the user is in the meantime', async () => {
    let finish = (_response: Response) => {}
    answers['POST /api/wishlist/2/shelf'] = () => new Promise((resolve) => (finish = resolve))
    const { choose, click, title, focused } = await open()
    await choose('Emma', 'Add to shelf')
    await click(edit('Momo'))
    finish(Response.json({ id: 72 }, { status: 201 }))
    await flushPromises()
    expect([title(), focused()]).toEqual(['Edit links', 'Edit links'])
  })

  it('waits with the row until the menu of another one is closed', async () => {
    let finish = (_response: Response) => {}
    answers['POST /api/wishlist/2/shelf'] = () => new Promise((resolve) => (finish = resolve))
    const { page, choose, click, names, focused } = await open()
    await choose('Emma', 'Add to shelf')
    await click(dots('Faust'))
    finish(Response.json({ id: 72 }, { status: 201 }))
    await flushPromises()
    expect(page.emitted('shelved')).toHaveLength(1)
    expect(names()).toHaveLength(3)
    await page.findAll('dialog')[1]!.trigger('cancel')
    await flushPromises()
    expect(names()).toEqual(['Momo', 'Faust'])
    expect(focused()).toBe(dots('Faust'))
  })

  it('says next to the book that the shelf is full, and goes on with the next one', async () => {
    answers['POST /api/wishlist/2/shelf'] = json(409, { errors: { form: 'Your shelf is full.' } })
    const { page, choose, names } = await open()
    await choose('Emma', 'Add to shelf')
    expect(page.findAll('li')[1]!.get('[role="alert"]').text()).toBe('Your shelf is full.')
    expect(page.findAll('[role="alert"]')).toHaveLength(1)
    expect(names()).toHaveLength(3)
    expect(page.emitted('shelved')).toBeUndefined()
    await choose('Momo', 'Add to shelf')
    expect(names()).toEqual(['Emma', 'Faust'])
    expect(page.findAll('li')[0]!.find('[role="alert"]').exists()).toBe(true)
  })
})

describe('editing the links', () => {
  it('starts with the links as they are, and leads back to the same book', async () => {
    const { page, click, title, focused, listIsHidden } = await open()
    await click(edit('Emma'))
    expect(title()).toBe('Edit links')
    expect(listIsHidden()).toBe(true)
    expect(page.findAll('input').map((input) => input.element.value)).toEqual([wish(2, '').amazon, wish(2, '').thalia])
    await click('Back')
    expect(title()).toBe('Wishlist')
    expect(focused()).toBe(edit('Emma'))
  })

  it('saves both and shows what the backend made of them', async () => {
    const saved = wish(2, 'Emma', { amazon: 'https://shop.example/' })
    answers['PUT /api/wishlist/2/links'] = json(200, saved)
    const { page, click, focused, names } = await open()
    await click(edit('Emma'))
    const [amazon, thalia] = page.findAll('input')
    await amazon!.setValue('https://shop.example')
    await thalia!.setValue('')
    await page.get('form').trigger('submit')
    await flushPromises()
    expect(JSON.parse(fetchMock.mock.lastCall![1]!.body as string)).toEqual({ amazon: 'https://shop.example', thalia: '' })
    expect(focused()).toBe(edit('Emma'))
    expect(names()).toEqual(['Momo', 'Emma', 'Faust'])
    expect(page.findAll('li')[1]!.findAll('a').map((link) => link.attributes('href'))).toEqual([saved.amazon, saved.thalia])
  })

  it('shows what is wrong below the field, and forgets it afterwards', async () => {
    const error = 'Enter a web address that starts with https://.'
    answers['PUT /api/wishlist/2/links'] = json(400, { errors: { thalia: error } })
    const { page, click, errors } = await open()
    await click(edit('Emma'))
    await page.findAll('input')[1]!.setValue('http://x')
    await page.get('form').trigger('submit')
    await flushPromises()
    expect(errors()).toEqual([error])
    expect(document.activeElement).toBe(page.findAll('input')[1]!.element)
    await click('Back')
    await click(edit('Emma'))
    expect(errors()).toEqual([])
    expect(page.findAll('input')[1]!.element.value).toBe(wish(2, '').thalia)
  })
})

describe('removing a book', () => {
  it('asks first, and leads back to the list', async () => {
    const { page, click, focused, names, title } = await open()
    await click(edit('Emma'))
    await click('Remove from wishlist')
    expect(page.text()).toContain('Remove this book?')
    expect(focused()).toBe('Cancel')
    await click('Cancel')
    expect(focused()).toContain('Remove from wishlist')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await click('Remove from wishlist')
    await click('Remove')
    expect(title()).toBe('Wishlist')
    expect(names()).toEqual(['Momo', 'Faust'])
    expect(focused()).toBe(edit('Faust'))
  })

  it('of the last one leaves the text for an empty list', async () => {
    answers['GET /api/wishlist'] = json(200, [wish(2, 'Emma')])
    const { click, focused } = await open()
    await click(edit('Emma'))
    await click('Remove from wishlist')
    await click('Remove')
    expect(focused()).toContain('No books here yet.')
  })

  it('stays open if it did not work', async () => {
    answers['DELETE /api/wishlist/2'] = json(404, { errors: { form: 'This book is no longer on your wishlist.' } })
    const { click, errors, title } = await open()
    await click(edit('Emma'))
    await click('Remove from wishlist')
    await click('Remove')
    expect([title(), errors()]).toEqual(['Edit links', ['This book is no longer on your wishlist.']])
  })
})
