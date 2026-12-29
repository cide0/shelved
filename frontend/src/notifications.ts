import { onMounted, onUnmounted, ref } from 'vue'
import { loanKinds, type AppNotification, type NewCount } from '../../shared/friends.ts'
import { distantLoanNews, loanNews } from './borrowing.ts'
import { loadCoins } from './coins.ts'
import { useEvents } from './events.ts'
import { call, json } from './session.ts'
import { loadSpins } from './spins.ts'

/** How many notifications the user has not seen yet. */
export const newCount = ref(0)

// An answer that was on its way while something else changed the number is out of date.
let changes = 0
let asking = false
let again = false
/** The shelf has something to load as soon as the backend has answered. */
let isAboutLoans = false
/** The latest notification about a loan that this page knows of. */
let lastLoan: number | undefined

/** What is open and also changes by itself, such as the list of notifications. */
const openLists = new Set<() => Promise<unknown>>()
/** Loads something again whenever something may be new, for as long as it is open. */
export function useLoadingAgain(load: () => Promise<unknown>) {
  onMounted(() => openLists.add(load))
  onUnmounted(() => openLists.delete(load))
}

async function loadCount() {
  // First, as an open list of notifications has seen all of them then. The number would only appear for a moment.
  await Promise.all([...openLists].map((load) => load()))
  const before = changes
  await call<NewCount>('/notifications/count', undefined, ({ count, latestLoan }) => {
    if (changes === before) newCount.value = count
    // The page may not have been told, for example while nobody could see it.
    const isMissed = lastLoan !== undefined && latestLoan > lastLoan
    lastLoan = latestLoan
    if (!isAboutLoans && !isMissed) return
    isAboutLoans = false
    distantLoanNews.value++
  })
}

/** Loads everything that others can change, apart from the shelf, which only follows if there is something new for it. */
export async function refresh() {
  if (document.hidden) return
  // The answers that are on their way may not know yet what has just happened.
  if (asking) return void (again = true)
  asking = true
  do {
    again = false
    // Somebody else may have given a book back, which pays the user. A spin may be used up on another device.
    await Promise.all([loadCount(), loadCoins(), loadSpins()])
  } while (again)
  asking = false
}

/**
 * Keeps the number up to date: as soon as the backend says that something is new, and when the user comes back to the
 * page. It also looks each minute, in case that the connection for this doesn't work.
 */
export function useNewCount() {
  const events = useEvents((news) => {
    if (news === 'loans') isAboutLoans = true
    void refresh()
  })
  const look = () => void (asking || refresh())
  const showOrHide = () => {
    events.update()
    look()
  }
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    showOrHide()
    timer = setInterval(look, 60_000)
    window.addEventListener('focus', look)
    document.addEventListener('visibilitychange', showOrHide)
  })
  onUnmounted(() => {
    events.close()
    clearInterval(timer)
    window.removeEventListener('focus', look)
    document.removeEventListener('visibilitychange', showOrHide)
    // Somebody else may log in next.
    changes++
    newCount.value = 0
    lastLoan = undefined
    isAboutLoans = false
  })
}

/** Everything that is loaded counts as seen. What arrives later stays new. */
export async function loadNewer(use: (list: AppNotification[]) => void) {
  let ids: number[] = []
  const errors = await call<AppNotification[]>('/notifications', undefined, (list) => {
    use(list)
    ids = list.filter(({ isNew }) => isNew).map(({ id }) => id)
  })
  if (ids.length) await markSeen(ids)
  return errors
}

/** The same when the user opens the list. */
export const loadNotifications = (use: (list: AppNotification[]) => void) =>
  loadNewer((list) => {
    use(list)
    // Also if it is not new, as the user may have seen it on another device.
    if (list.some(({ kind }) => loanKinds.includes(kind))) loanNews.value++
  })

const markSeen = (ids: number[]) =>
  call<Pick<NewCount, 'count'>>('/notifications/seen', json('POST', { ids }), ({ count }) => {
    changes++
    newCount.value = count
  })
