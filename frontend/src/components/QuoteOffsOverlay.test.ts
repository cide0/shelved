import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { secondsPerQuote, type Progress, type QuoteOff, type Ranked, type Rival } from '../../../shared/quoteOffs.ts'
import { refresh } from '../notifications.ts'
import { user } from '../session.ts'
import QuoteOffsOverlay from './QuoteOffsOverlay.vue'
import { addDialogs, addPopovers } from './testDialog.ts'

enableAutoUnmount(afterEach)

const jonas = { id: 8, username: 'Jonas', picture: null }
const leni = { id: 9, username: 'Leni', picture: null }
const self = { id: 7, username: 'mira', picture: null }
const bookOf = (title: string) => ({ title, author: `Author of ${title}`, coverUrl: null, spineColor: '#000000', textColor: '#FFFFFF' })
const books = ['Dune', 'Emma', 'Momo'].map(bookOf)
const free = { round: null, missing: null, isPaidToday: false, last: null }

let rivals: Rival[]
let leaders: Ranked[]
let progress: Progress
let sent: [method: string, path: string, body: unknown][]
/** The path of a call that doesn't work. */
let failing: string | undefined
/** What the backend says to an answer. */
let answer: (book: number | null) => Response

beforeEach(() => {
  addDialogs()
  addPopovers()
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance', 'Date'], now: new Date('2026-12-30T12:00:00Z') })
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  rivals = [{ person: jonas, ...free }]
  leaders = []
  sent = []
  failing = undefined
  progress = { id: 3, state: 'play', guessed: [], current: { text: 'The first quote.', left: secondsPerQuote * 1000 }, result: null }
  answer = (book) => {
    const guessed = [...progress.guessed, { text: progress.current!.text, right: 1, chosen: book }]
    return Response.json((progress = { ...progress, guessed, current: null }))
  }
  vi.stubGlobal('fetch', async (path: string, options?: RequestInit) => {
    const round = (): QuoteOff => ({ ...progress, friend: jonas, books: progress.books ?? books })
    if (path === failing) return Response.json({ errors: { form: 'This did not work.' } }, { status: 500 })
    if (path === '/api/me/coins') return Response.json({ coins: 1000 })
    if (path.startsWith('/api/quote-offs?zone=')) return Response.json(rivals)
    if (path === '/api/quote-offs/leaderboard') return Response.json(leaders)
    if (path === '/api/quote-offs/3' && !options?.method) return Response.json(round())
    const body = options?.body ? JSON.parse(options.body as string) : undefined
    sent.push([options!.method!, path, body])
    if (path.endsWith('/answer')) return answer(body.book)
    if (path.endsWith('/next')) return Response.json((progress = { ...progress, current: { text: 'Another quote.', left: secondsPerQuote * 1000 } }))
    if (path.endsWith('/invitation') || path.endsWith('/seen')) return new Response(null, { status: 204 })
    return Response.json(round())
  })
  user.value = { ...self, isAdmin: false, bookLanguage: 'en' }
})
afterEach(() => {
  user.value = null
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function open(round?: number) {
  const page = mount(QuoteOffsOverlay, { props: { round: round === undefined ? undefined : { id: round, friend: jonas } }, attachTo: document.body })
  await flushPromises()
  const button = (name: string) => page.findAll('button').find((one) => one.text().startsWith(name))
  return {
    page,
    button,
    click: async (name: string) => {
      // A click later than a double click could be.
      vi.advanceTimersByTime(600)
      await button(name)!.trigger('click', { detail: 1 })
      await flushPromises()
    },
    pass: async (time: number) => {
      vi.advanceTimersByTime(time)
      await flushPromises()
    },
  }
}

it('shows the first quote at once after a challenge, and shows if an answer was right or wrong', async () => {
  const { page, click, button } = await open()
  await click('Challenge')
  expect(sent).toMatchObject([['POST', '/api/quote-offs', { friend: 8 }]])
  expect(page.get('h2').text()).toBe('You and Jonas')
  expect(page.get('blockquote').text()).toBe('The first quote.')
  expect(document.activeElement).toBe(page.get('input[name="quote-off-search"]').element)
  expect(page.findAll('.choice strong').map((title) => title.text())).toEqual(['Dune', 'Emma', 'Momo'])

  await click('MomoMomo')
  expect(sent.at(-1)).toEqual(['POST', '/api/quote-offs/3/answer', { quote: 0, book: 2 }])
  expect(page.get('.verdict').text()).toContain('Not this one')
  expect(page.get('.choice.right').text()).toContain('Emma')
  expect(page.get('.choice.wrong').text()).toContain('Momo')

  await click('Next quote')
  expect(page.get('h3').text()).toBe('Quote 2 of 6')
  await click('EmmaEmma')
  expect(page.get('.verdict').text()).toContain('Right!')
  expect(page.find('.choice.wrong').exists()).toBe(false)
  expect(button('Next quote')).toBeDefined()
})

it('explains the game beside the title of the list, but not in a round', async () => {
  const { page, click } = await open()
  const icon = () => page.find('button[aria-label="How it works"]')
  const isOpen = () => icon().attributes('aria-expanded') === 'true'
  expect(page.get('[popover]').text()).toContain(`You have ${secondsPerQuote} seconds per quote.`)

  await icon().trigger('click')
  expect(isOpen()).toBe(true)
  const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
  icon().element.dispatchEvent(esc)
  await flushPromises()
  // Otherwise, the browser would close the overlay too.
  expect(esc.defaultPrevented).toBe(true)
  expect(isOpen()).toBe(false)

  // The mouse opens it too, and then a click only keeps it open.
  icon().element.parentElement!.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
  await flushPromises()
  expect(isOpen()).toBe(true)
  await icon().trigger('click')
  expect(isOpen()).toBe(true)
  await icon().trigger('click')
  expect(isOpen()).toBe(false)

  await click('Challenge')
  expect(icon().exists()).toBe(false)
})

it('ignores the second click of a double click, which would be meant for what is gone', async () => {
  const { page, click, button } = await open()
  await click('Challenge')
  await page.findAll('.choice')[0]!.trigger('click', { detail: 2 })
  expect(sent).toHaveLength(1)
  await click('EmmaEmma')
  await button('Next quote')!.trigger('click', { detail: 2 })
  expect(sent).toHaveLength(2)
})

it('has the buttons below what scrolls, and gives them the focus after an answer', async () => {
  const { page, click, button } = await open()
  /** The names of the buttons in the footer. */
  const shown = () => page.findAll('.footer button').map((one) => one.text())
  expect(shown()).toEqual([])
  await click('Challenge')
  expect(shown()).toEqual([])
  await click('EmmaEmma')
  expect(shown()).toEqual(['Next quote'])
  expect(document.activeElement).toBe(button('Next quote')!.element)
  await click('Next quote')
  answer = () => Response.json({ ...progress, state: 'finished', current: null, guessed: [{ text: 'One', right: 0, chosen: 0 }] })
  await click('EmmaEmma')
  expect(shown()).toEqual(['See result'])
  await click('See result')
  expect(shown()).toEqual(['Done'])
  await click('Done')
  expect(shown()).toEqual([])
})

it('counts a quote as wrong when the time is over', async () => {
  const { page, click, pass } = await open()
  await click('Challenge')
  await pass((secondsPerQuote - 8) * 1000)
  expect(page.get('.seconds').text()).toBe('8')
  await pass(8_100)
  expect(sent.at(-1)).toEqual(['POST', '/api/quote-offs/3/answer', { quote: 0, book: null }])
  expect(page.get('.verdict').text()).toContain('Time’s over')
  expect(page.get('.choice.right').text()).toContain('Emma')
  // Only once.
  await pass(5_000)
  expect(sent).toHaveLength(2)
})

it('goes on with a running quote, and only closes with a click beside it when no time is lost', async () => {
  progress.current!.left = 7_000
  const { page, click } = await open(3)
  expect(page.get('.seconds').text()).toBe('7')
  const clickBeside = async () => {
    for (const event of ['mousedown', 'mouseup', 'click']) await page.get('dialog').trigger(event, { detail: 1 })
  }
  await clickBeside()
  expect(page.emitted('close')).toBeUndefined()
  await click('EmmaEmma')
  await clickBeside()
  expect(page.emitted('close')).toHaveLength(1)
})

it('finds a book, and takes the only one that is left with the enter key', async () => {
  const { page, click } = await open()
  await click('Challenge')
  await page.get('input[name="quote-off-search"]').setValue('emm')
  expect(page.findAll('.choice')).toHaveLength(1)
  await page.get('.game form').trigger('submit')
  await flushPromises()
  expect(sent.at(-1)![2]).toEqual({ quote: 0, book: 1 })
})

it('can try again when the answer could not be sent', async () => {
  const { page, click, pass } = await open()
  await click('Challenge')
  const works = answer
  answer = () => Response.json({ errors: { form: 'Something went wrong.' } }, { status: 500 })
  await pass(secondsPerQuote * 1000 + 100)
  expect(page.get('[role="alert"]').text()).toBe('Something went wrong.')
  answer = works
  await click('Try again')
  expect(page.get('.verdict').text()).toContain('Time’s over')
})

it('shows the result with both answers and the coins', async () => {
  progress = {
    id: 3,
    state: 'finished',
    current: null,
    guessed: [
      { text: 'One\n\n \nmore', right: 0, chosen: 0, theirs: 2 },
      { text: 'Two', right: 1, chosen: null, theirs: 1 },
    ],
    result: { own: 4, theirs: 2, coins: 1000, isPaid: true },
  }
  const { page, click } = await open(3)
  expect(page.get('h3').text()).toBe('You won!')
  expect(page.get('.coins').text()).toContain('+1,000')
  expect(page.get('.result blockquote').element.textContent).toBe('One\nmore')
  expect(page.findAll('.result .book strong').map((title) => title.text())).toEqual(['Dune', 'Emma'])
  const [one, two] = page.findAll('.result li').map((row) => row.text())
  expect(one).toMatch(/You: right.*Jonas: Momo/)
  expect(two).toMatch(/You: no answer.*Jonas: right/)
  // The coins are paid now.
  expect(sent).toEqual([['POST', '/api/quote-offs/3/seen', undefined]])
  await click('Done')
  expect(page.get('h2').text()).toBe('Quote Offs')
  expect(sent).toHaveLength(1)
})

it('marks what the user got right, and leads from each dot to its quote', async () => {
  const scrollIntoView = vi.fn()
  Element.prototype.scrollIntoView = scrollIntoView
  onTestFinished(() => void Reflect.deleteProperty(Element.prototype, 'scrollIntoView'))
  progress = {
    id: 3,
    state: 'finished',
    current: null,
    guessed: [
      { text: 'One', right: 0, chosen: 0, theirs: 2 },
      { text: 'Two', right: 1, chosen: null, theirs: 1 },
    ],
    result: { own: 1, theirs: 1, coins: 500, isPaid: true },
  }
  const { page } = await open(3)
  const cards = page.findAll('.result li')
  expect(cards.map((card) => card.classes('solved'))).toEqual([true, false])
  const labelsOf = (group: string) => page.findAll(`[aria-label="${group}"] button`).map((dot) => dot.attributes('aria-label'))
  expect(labelsOf('Your answers')).toEqual(['Quote 1: right', 'Quote 2: wrong'])
  expect(labelsOf('Answers of Jonas')).toEqual(['Quote 1: wrong', 'Quote 2: right'])

  await page.get('[aria-label="Your answers"] [aria-label="Quote 2: wrong"]').trigger('click')
  await flushPromises()
  expect(scrollIntoView.mock.contexts).toEqual([cards[1]!.element])
  expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' })
  expect(document.activeElement).toBe(cards[1]!.element)
  expect(cards[1]!.classes('shown')).toBe(true)
  await cards[1]!.trigger('animationend')
  expect(cards[1]!.classes('shown')).toBe(false)
})

it('leaves out the answers of the friend as long as the round is not finished', async () => {
  progress = { id: 3, state: 'wait', current: null, guessed: [{ text: 'One', right: 0, chosen: 2 }], result: null }
  const { page } = await open(3)
  expect(page.findAll('.result .answers p').map((row) => row.text())).toEqual(['You: Momo'])
  expect(page.findAll('.result .dots button').map((dot) => dot.attributes('aria-label'))).toEqual(['Quote 1: wrong'])
})

it('names the right books after the last answer, when the list is another one', async () => {
  answer = () =>
    Response.json({
      ...progress,
      state: 'finished',
      current: null,
      guessed: [{ text: 'The first quote.', right: 0, chosen: 0, theirs: 1 }],
      result: { own: 1, theirs: 0, coins: 0, isPaid: false },
      books: [bookOf('Momo'), bookOf('Dune')],
    })
  const { page, click } = await open(3)
  await click('MomoMomo')
  expect(page.get('.choice.right').text()).toContain('Momo')
  // The right book is not the result yet.
  const seen = () => sent.filter(([, path]) => path === '/api/quote-offs/3/seen')
  expect(seen()).toEqual([])
  await click('See result')
  expect(seen()).toHaveLength(1)
  expect(page.get('.result li').text()).toMatch(/Momo.*You: right.*Jonas: Dune/)
})

it('says how long the friend has when only the user has played', async () => {
  progress = { ...progress, state: 'wait', current: null }
  expect((await open(3)).page.text()).toContain('Jonas has 5 days to accept, and then 1 day to play.')
})

/** What the user sees of a round in which their time has not started yet. */
const isFirstQuote = (page: Awaited<ReturnType<typeof open>>['page']) =>
  page.get('h3').text() === 'Quote 1 of 6' && page.get('.seconds').text() === String(secondsPerQuote)

it('begins with the first quote after an invitation was accepted, but never with a later one', async () => {
  progress.current = null
  const { page } = await open(3)
  expect(sent).toEqual([['POST', '/api/quote-offs/3/next', undefined]])
  expect(isFirstQuote(page)).toBe(true)

  sent = []
  progress = { ...progress, guessed: [{ text: 'One', right: 0, chosen: 0 }], current: null }
  const other = await open(3)
  expect(sent).toEqual([])
  expect(other.button('Next quote')).toBeDefined()
})

it('waits without the list until the round from a notification is there, and shows the list if that fails', async () => {
  failing = '/api/quote-offs/4'
  const page = mount(QuoteOffsOverlay, { props: { round: { id: 4, friend: jonas } }, attachTo: document.body })
  expect(page.get('h2').text()).toBe('You and Jonas')
  expect(page.find('.lists').exists()).toBe(false)
  await flushPromises()
  expect(page.get('h2').text()).toBe('Quote Offs')
  expect(document.activeElement).toBe(page.get('h2').element)
  expect(page.get('[role="alert"]').text()).toBe('This did not work.')
  expect(page.findAll('.rivals li')).toHaveLength(1)
})

it('starts only one round, also with clicks on two friends', async () => {
  rivals.push({ person: leni, ...free })
  const { page } = await open()
  vi.advanceTimersByTime(600)
  const buttons = page.findAll('.rivals button')
  await Promise.all(buttons.map((one) => one.trigger('click', { detail: 1 })))
  await flushPromises()
  expect(sent).toMatchObject([['POST', '/api/quote-offs', { friend: 8 }]])
  // The second click of a double click on "Done" or "Back" doesn't start one either.
  await page.get('[aria-label="Back"]').trigger('click')
  await flushPromises()
  await page.get('.rivals button').trigger('click', { detail: 2 })
  await flushPromises()
  expect(sent).toHaveLength(1)
})

it('says beside the friend what is wrong, and can try again', async () => {
  failing = '/api/quote-offs'
  const { page, click } = await open()
  await click('Challenge')
  expect(page.get('.rivals li [role="alert"]').text()).toBe('This did not work.')
  failing = undefined
  await click('Challenge')
  expect(isFirstQuote(page)).toBe(true)
})

it('can go on when the invitation is accepted, but the first quote did not arrive', async () => {
  const until = '2027-01-04T12:00:00Z'
  rivals = [{ person: jonas, ...free, round: { id: 3, state: 'invited', until } }]
  progress.current = null
  failing = '/api/quote-offs/3/next'
  const { page, click, button } = await open()
  const clicked = click('Accept')
  rivals = [{ person: jonas, ...free, round: { id: 3, state: 'play', until } }]
  await clicked
  expect(page.get('.rivals li [role="alert"]').text()).toBe('This did not work.')
  expect(button('Accept')).toBeUndefined()
  failing = undefined
  await click('Continue')
  expect(isFirstQuote(page)).toBe(true)
})

it('does not start the time when the overlay was closed before the invitation is accepted', async () => {
  rivals = [{ person: jonas, ...free, round: { id: 3, state: 'invited', until: '2027-01-04T12:00:00Z' } }]
  progress.current = null
  const { page, button } = await open()
  void button('Accept')!.trigger('click')
  page.unmount()
  await flushPromises()
  expect(sent).toEqual([['POST', '/api/quote-offs/3/accept', undefined]])
})

/** With normal spaces, also in the date. */
const noteOf = (note: { text: () => string }) => note.text().replace(/\s/g, ' ')

it('also says the time of the day when less than two days are left', async () => {
  const rivalUntil = (person: Rival['person'], until: string): Rival => ({ person, ...free, round: { id: 3, state: 'play', until } })
  // Without a zone, it is the time of the user.
  rivals = [rivalUntil(jonas, '2026-12-31T15:14:00'), rivalUntil(leni, '2027-01-04T15:14:00')]
  const { page } = await open()
  expect(page.findAll('.rivals p').map(noteOf)).toEqual([
    'It is your turn, until Dec 31, 3:14 PM.',
    'It is your turn, until Jan 4.',
  ])
})

it('offers what is possible with each friend, and has those first who wait for the user', async () => {
  const until = '2027-01-04T12:00:00Z'
  rivals = [
    { person: { ...jonas, id: 1, username: 'Anna' }, ...free, missing: 'Your books need 1 more quote.' },
    { person: { ...jonas, id: 2, username: 'Ben' }, ...free, last: { id: 5, own: 2, theirs: 4, isSeen: true }, isPaidToday: true },
    { person: { ...jonas, id: 4, username: 'Cleo' }, ...free, round: { id: 6, state: 'wait', until } },
    { person: jonas, ...free, round: { id: 3, state: 'invited', until } },
  ]
  const { page, click } = await open()
  const rows = page.findAll('.rivals li')
  expect(rows.map((row) => row.get('strong').text())).toEqual(['Jonas', 'Anna', 'Ben', 'Cleo'])
  expect(rows.map((row) => noteOf(row.get('p')))).toEqual([
    'Jonas challenges you. Answer until Jan 4.',
    'Your books need 1 more quote.',
    'You lost 2 to 4. No more coins today.',
    'Waiting for Cleo, until Jan 4.',
  ])
  /** Without what is only for screen readers. */
  const shownText = (button: Element) => button.textContent!.replace(button.querySelector('.hidden')?.textContent ?? '', '').trim()
  const buttonsOf = (row: (typeof rows)[number]) => row.findAll('button').map(({ element }) => (element.disabled ? '-' : '') + shownText(element))
  expect(rows.map(buttonsOf)).toEqual([
    ['Accept', 'Decline'],
    ['-Challenge'],
    ['Challenge', 'Last round'],
    [],
  ])
  progress.current = null
  await click('Accept')
  expect(sent.map(([, path]) => path)).toEqual(['/api/quote-offs/3/accept', '/api/quote-offs/3/next'])
  expect(page.get('h2').text()).toBe('You and Jonas')
  expect(isFirstQuote(page)).toBe(true)
})

it('can search the friends, whose order and search stay when the list is loaded again', async () => {
  const jorg = { id: 10, username: 'Jörg', picture: null }
  const round = { id: 4, state: 'play' as const, until: '2026-10-20T10:00:00Z' }
  rivals = [{ person: jonas, ...free }, { person: jorg, ...free }, { person: leni, ...free, round }]
  const { page } = await open()
  const names = () =>
    page.findAll<HTMLElement>('.rivals > li').filter((row) => row.element.style.display !== 'none').map((row) => row.get('strong').text())
  const search = page.get<HTMLInputElement>('[role="search"] input')
  await search.setValue('N')
  expect(names()).toEqual(['Leni', 'Jonas'])
  await search.setValue('jorg')
  expect(names()).toEqual(['Jörg'])

  // The round of Leni is over now, and somebody new is there.
  rivals = [{ person: jonas, ...free }, { person: jorg, ...free }, { person: { ...jorg, id: 11, username: 'Jorge' }, ...free }]
  await refresh()
  await flushPromises()
  expect(search.element.value).toBe('jorg')
  expect(names()).toEqual(['Jörg', 'Jorge'])

  await search.setValue('x')
  expect(names()).toEqual([])
  expect(page.get('.rivals').isVisible()).toBe(false)
  expect(page.get('[role="status"].none').text()).toBe('No matching friends')

  const pressEsc = () => {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    search.element.dispatchEvent(event)
    return event.defaultPrevented
  }
  expect(pressEsc()).toBe(true)
  await flushPromises()
  expect(search.element.value).toBe('')
  expect(names()).toEqual(['Jonas', 'Jörg', 'Jorge'])
  // Now it closes the overlay.
  expect(pressEsc()).toBe(false)

  await page.findAll('input[type="radio"]')[1]!.setValue(true)
  await flushPromises()
  expect(page.find('[role="search"]').exists()).toBe(false)
})

it('has no search without friends to play against', async () => {
  rivals = []
  const { page } = await open()
  expect(page.find('[role="search"]').exists()).toBe(false)
})

it('offers a result that the user has not seen yet first, whatever else is going on', async () => {
  const until = '2027-01-04T12:00:00Z'
  const last = { id: 3, own: 4, theirs: 2, isSeen: false }
  const person = (id: number, username: string) => ({ ...jonas, id, username })
  rivals = [
    { person: person(1, 'Anna'), ...free },
    { person: person(2, 'Ben'), ...free, last, isPaidToday: true },
    { person: person(4, 'Cleo'), ...free, last, missing: 'Your books need 1 more quote.' },
    { person: person(5, 'Dora'), ...free, last, round: { id: 6, state: 'wait', until } },
    { person: person(6, 'Emil'), ...free, last, round: { id: 7, state: 'invited', until } },
  ]
  progress = { id: 3, state: 'finished', current: null, guessed: [], result: { own: 4, theirs: 2, coins: 1000, isPaid: true } }
  const { page, click } = await open()
  const rows = page.findAll('.rivals li').map((row) => [
    row.get('strong').text(),
    row.get('p').text(),
    ...row.findAll('button').map((button) => `${button.text().slice(0, 6)} ${button.classes().join()}`),
  ])
  expect(rows).toEqual([
    ['Ben', 'Your result is ready.', 'See re accent', 'Challe outlined'],
    ['Cleo', 'Your result is ready. Your books need 1 more quote.', 'See re accent', 'Challe outlined'],
    ['Dora', 'Your result is ready. Waiting for Dora, until Jan\u00a04.', 'See re accent'],
    ['Emil', 'Your result is ready. Emil challenges you. Answer until Jan\u00a04.', 'Accept accent', 'Declin outlined', 'See re outlined'],
    ['Anna', 'No round so far.', 'Challe accent'],
  ])
  await click('See result')
  expect(page.get('h3').text()).toBe('You won!')
  expect(sent).toEqual([['POST', '/api/quote-offs/3/seen', undefined]])
})

it('pays nothing while the friend still has to play', async () => {
  answer = () => Response.json({ ...progress, state: 'wait', current: null, guessed: [{ text: 'The first quote.', right: 0, chosen: 0 }] })
  const { page, click } = await open(3)
  await click('DuneDune')
  await click('Finish')
  expect(page.get('h3').text()).toBe('You got 1 of 6 right')
  expect(sent.map(([, path]) => path)).toEqual(['/api/quote-offs/3/answer'])
})

it('shows the leaderboard, and how somebody did against others', async () => {
  leaders = [
    { person: leni, wins: 3, losses: 1, ties: 0, against: [{ person: self, wins: 2, losses: 1, ties: 0 }] },
    { person: self, wins: 1, losses: 1, ties: 1, against: [] },
    { person: jonas, wins: 0, losses: 0, ties: 0, against: [] },
  ]
  const { page } = await open()
  await page.findAll('input[type="radio"]')[1]!.setValue(true)
  await flushPromises()
  const rows = page.findAll('ol > li')
  expect(rows.map((row) => [row.get('.name').text(), row.get('.rate').text()])).toEqual([['Leni', '75%'], ['You', '33%'], ['Jonas', '–']])
  await rows[0]!.get('button').trigger('click')
  expect(rows[0]!.get('.details').text()).toContain('All rounds: 3 wins, 1 loss, 0 ties')
  expect(rows[0]!.get('.details li').text()).toContain('Against you2 wins, 1 loss, 0 ties')
})
