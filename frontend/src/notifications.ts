import { onMounted, onUnmounted, ref } from 'vue'
import type { AppNotification, NotificationKind } from '../../shared/friends.ts'
import { loanNews } from './borrowing.ts'
import { loadCoins } from './coins.ts'
import { call, json } from './session.ts'
import { loadSpins } from './spins.ts'

type Count = { count: number }

/** After these, the open shelf has other books, or others can be requested there. */
const loanKinds: NotificationKind[] = [
  'borrow_accepted',
  'borrow_declined',
  'borrow_missed',
  'book_returned',
  'book_marked_returned',
  'borrower_deleted',
  'owner_deleted',
]

/** How many notifications the user has not seen yet. */
export const newCount = ref(0)

// An answer that was on its way while something else changed the number is out of date.
let changes = 0
let asking = false

export async function refresh() {
  if (asking || document.hidden) return
  asking = true
  const before = changes
  const request = call<Count>('/notifications/count', undefined, ({ count }) => {
    if (changes === before) newCount.value = count
  })
  // Somebody else may have given a book back, which pays the user. A spin may be used up on another device.
  await Promise.all([request, loadCoins(), loadSpins()])
  asking = false
}

/** Keeps the number up to date: each minute while the page is visible, and when the user comes back to it. */
export function useNewCount() {
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    void refresh()
    timer = setInterval(refresh, 60_000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
  })
  onUnmounted(() => {
    clearInterval(timer)
    window.removeEventListener('focus', refresh)
    document.removeEventListener('visibilitychange', refresh)
    // Somebody else may log in next.
    changes++
    newCount.value = 0
  })
}

/** Everything that is loaded counts as seen. What arrives later stays new. */
export const loadNotifications = (use: (list: AppNotification[]) => void) =>
  call<AppNotification[]>('/notifications', undefined, (list) => {
    use(list)
    // Also if it is not new, as the user may have seen it on another device.
    if (list.some(({ kind }) => loanKinds.includes(kind))) loanNews.value++
    const ids = list.filter(({ isNew }) => isNew).map(({ id }) => id)
    if (ids.length) void markSeen(ids)
  })

const markSeen = (ids: number[]) =>
  call<Count>('/notifications/seen', json('POST', { ids }), ({ count }) => {
    changes++
    newCount.value = count
  })
