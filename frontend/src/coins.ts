import { ref, watch } from 'vue'
import { call, user } from './session.ts'

/** How many coins the user has, as soon as the backend has said it. */
export const coins = ref<number>()

// Somebody else may log in next.
watch(() => user.value?.id, () => (coins.value = undefined), { flush: 'sync' })

let asking = false
let again = false

/** One request follows the other, so that an older number never replaces a newer one. */
export async function loadCoins() {
  // The answer that is on its way may not know yet what has just happened.
  if (asking) return void (again = true)
  asking = true
  do {
    again = false
    const asker = user.value?.id
    await call<{ coins: number }>('/me/coins', undefined, (answer) => {
      if (user.value?.id === asker) coins.value = answer.coins
    })
  } while (again)
  asking = false
}

/** For every request that can earn coins. It also looks after a failed one, as only its answer may be lost. */
export const earning = <Answer>(request: Promise<Answer>): Promise<Answer> => request.finally(() => void loadCoins())
