/*
 * PREVIEW ONLY. The coins and spins, kept in this browser. In the app the
 * backend takes this over with the same two calls:
 *
 *   read()        -> { coins, lastSpin, respins }
 *   spin(prizes)  -> { prizeId, coins, lastSpin, respins } - takes a spin,
 *                    draws the prize and books it, all at once; throws when
 *                    there is no spin left
 *
 * `lastSpin` is the day of the last free spin, "2026-12-24", in the user's
 * own time zone. `coins` and `respins` are the new totals, win included.
 */
const KEY = 'shelved-wheel-preview';
const EMPTY = { coins: 0, lastSpin: null, respins: 0 };
let memory = { ...EMPTY };

function load() {
  try {
    memory = { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {
    // No storage here: this visit only.
  }
  return { ...memory };
}

function save(state) {
  memory = state;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // As above.
  }
}

function today() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** A field drawn by its chance. */
function draw(prizes) {
  let value = Math.random() * prizes.reduce((sum, prize) => sum + prize.chance, 0);
  return prizes.find((prize) => (value -= prize.chance) < 0) || prizes[prizes.length - 1];
}

export const store = {
  // What the next spins land on: a prize's id without its "-a" or "-b", or null for a real draw.
  landOn: null,

  async read() {
    return load();
  },

  async spin(prizes) {
    const state = load();
    if (state.lastSpin !== today()) {
      state.lastSpin = today();
    } else if (state.respins > 0) {
      state.respins -= 1;
    } else {
      throw new Error('No spins left');
    }
    const wanted = prizes.filter((prize) => prize.id.replace(/-[ab]$/, '') === this.landOn);
    const prize = draw(wanted.length ? wanted : prizes);
    state.coins += prize.coins || 0;
    state.respins += prize.respins || 0;
    save(state);
    return { prizeId: prize.id, ...state };
  },

  giveSpins(count) {
    const state = load();
    save({ ...state, respins: state.respins + count });
  },

  startOver() {
    save({ ...EMPTY });
  },
};
