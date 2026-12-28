import { computed, ref, watch } from 'vue'
import type { FormErrors } from '../../shared/accounts.ts'
import type { Bought } from '../../shared/shop.ts'
import { startAudio } from './audio.ts'
import { placeOf, pressOf, type Press } from './press.ts'
import { call, user } from './session.ts'

/** How many coins the user has, as soon as the backend has said it. */
export const coins = ref<number>()
/** Coins that are saved already, but still on their way to the balance. */
const flying = ref(0)
/** What the menu bar shows. */
export const balance = computed(() => (coins.value === undefined ? undefined : coins.value - flying.value))

/** From the answer of the backend until the last new coin has landed. */
export const coinsFlying = computed(() => flying.value > 0)

export const formatCoins = (amount: number) => amount.toLocaleString('en-US')

// Somebody else may log in next.
watch(
  () => user.value?.id,
  () => {
    coins.value = undefined
    flying.value = 0
  },
  { flush: 'sync' },
)

/** Where the user has last clicked. It is not known for keys, and then the coins start in the middle of the screen. */
let pressed: Press | undefined
window.addEventListener('pointerdown', (event) => (pressed = pressOf(event)), true)
window.addEventListener('keydown', () => (pressed = undefined), true)
/** Where the user has done what the next answer may pay for. */
let place: Press | undefined

/** Takes over a balance from the backend. If it is higher than the last one, the difference flies to it. */
function receive(now: number, from?: Press) {
  const gain = now - (coins.value ?? now)
  if (gain > 0) {
    flying.value += gain
    // It is large, so it is only loaded when something flies. Without it, the coins are just there.
    import('./wheel/flyingCoins.ts').then(
      // Only now, as an overlay may have closed or the page may have moved since the click.
      ({ flyEarned }) => flyEarned(gain, placeOf(from)),
      () => landCoins(gain),
    )
  }
  coins.value = now
}

let asking = false
let again = false
/** An answer that was on its way while a spin changed the balance is out of date. */
let changes = 0
let held = false

/** One request follows the other, so that an older number never replaces a newer one. */
export async function loadCoins() {
  // The answer that is on its way may not know yet what has just happened.
  if (asking) return void (again = true)
  asking = true
  do {
    again = false
    const asker = user.value?.id
    const before = changes
    // Only for this answer. What is earned while it is on its way has its own place.
    const from = place
    place = undefined
    await call<{ coins: number }>('/me/coins', undefined, (answer) => {
      if (user.value?.id === asker && !held && before === changes) receive(answer.coins, from)
    })
  } while (again)
  asking = false
}

/** For every request that can change the balance. It also looks after a failed one, as only its answer may be lost. */
export const earning = <Answer>(request: Promise<Answer>): Promise<Answer> => askAfter(request, pressed)

function askAfter<Answer>(request: Promise<Answer>, from?: Press): Promise<Answer> {
  // Now, as some browsers only allow sounds right after the click.
  startAudio()
  // While the request is on its way, so that nothing holds up the coins later.
  import('./wheel/flyingCoins.ts').then(({ prepareFlight }) => prepareFlight(), () => {})
  return request.finally(() => {
    place = from ?? place
    void loadCoins()
  })
}

/** Whether it is enough for a price. Coins that are still flying don't count yet. */
export const canPay = (price: number) => (balance.value ?? 0) >= price

/** For everything that costs coins. The balance goes down as soon as the answer is here. */
export const buying = <Answer>(
  path: string,
  options: RequestInit,
  use: (answer: Answer) => void,
): Promise<FormErrors | undefined> => {
  const asker = user.value?.id
  // Without a place, as coins that arrive now were not earned with this click.
  return askAfter(
    call<Answer & Bought>(path, options, (answer) => {
      if (user.value?.id !== asker) return
      changes++
      coins.value = answer.coins
      use(answer)
    }),
  )
}

/** While the wheel is asked for a prize, the balance stays as it is. A new one could already contain the win. */
export const holdBalance = () => void (held = true)

/** Takes over the balance after a spin. The win is part of it, but only shows with landCoins. */
export function releaseBalance(after?: { coins: number; win: number }) {
  held = false
  changes++
  if (after) {
    // Something else may have been earned in the meantime.
    receive(after.coins - after.win)
    coins.value = after.coins
    flying.value += after.win
  }
  // The same without an answer of the wheel.
  void loadCoins()
}

export const landCoins = (amount: number) => void (flying.value = Math.max(0, flying.value - amount))
