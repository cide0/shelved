import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { prizes, type Prize, type SpinResult, type Spins } from '../../shared/wheel.ts'
import { buying, holdBalance, releaseBalance } from './coins.ts'
import { call, json, user } from './session.ts'

const now = ref(Date.now())
/** When the free spin is there, on the clock of this device, as soon as the backend has said it. */
const freeAt = ref<number>()
/** Won spins that are left. */
const respins = ref(0)

const isFree = computed(() => freeAt.value !== undefined && now.value >= freeAt.value)
export const spinsLeft = computed(() => respins.value + (isFree.value ? 1 : 0))
/** From the click on the wheel until it stands still. */
export const turning = ref(false)

/** How long it takes until the next free spin, such as "5h 04m 09s". */
export const countdown = computed(() => {
  if (freeAt.value === undefined || isFree.value) return
  const seconds = Math.ceil((freeAt.value - now.value) / 1000)
  const pad = (value: number) => String(value).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  return `${hours ? `${hours}h ${pad(minutes)}m` : `${minutes}m`} ${pad(seconds % 60)}s`
})

/** Lets the free spin come back without a new request. */
export function useClock() {
  const tick = () => (now.value = Date.now())
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    timer = setInterval(tick, 1000)
    // In the background, the browser may stop the timer.
    document.addEventListener('visibilitychange', tick)
  })
  onUnmounted(() => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', tick)
  })
}

function show(spins: Spins) {
  now.value = Date.now()
  freeAt.value = now.value + spins.wait
  respins.value = spins.respins
}

/** An answer that was on its way during a spin is out of date. */
let changes = 0

// Somebody else may log in next.
watch(
  () => user.value?.id,
  () => {
    changes++
    freeAt.value = undefined
    respins.value = 0
  },
  { flush: 'sync' },
)

/** The backend finds out what day it is there. */
const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export async function loadSpins() {
  // The answer could already contain won respins.
  if (turning.value) return
  const before = changes
  return call<Spins>(`/wheel?zone=${encodeURIComponent(timeZone())}`, undefined, (spins) => {
    if (changes === before) show(spins)
  })
}

/** One more spin, which is kept like a won one. */
export const buySpin = () =>
  buying<Spins>('/wheel/spins', json('POST', { zone: timeZone() }), (spins) => {
    changes++
    show(spins)
  })

/** The backend saves the prize at once. The rest of the app only learns about it with stopTurning and landCoins. */
export async function takeSpin(): Promise<{ prize?: Prize; problem?: string }> {
  turning.value = true
  changes++
  holdBalance()
  const asker = user.value?.id
  let prize: Prize | undefined
  const errors = await call<SpinResult>('/wheel/spin', json('POST', { zone: timeZone() }), (result) => {
    if (user.value?.id !== asker) return
    prize = prizes.find(({ id }) => id === result.prize)!
    show({ ...result, respins: result.respins - prize.respins })
    releaseBalance({ coins: result.coins, win: prize.coins })
  })
  if (prize) return { prize }
  turning.value = false
  // Another window may have used the spin, or only the answer is lost.
  releaseBalance()
  void loadSpins()
  return { problem: errors?.form }
}

export function stopTurning(prize: Prize) {
  respins.value += prize.respins
  turning.value = false
}
