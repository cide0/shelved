/*
 * The wheel's fields, clockwise from the top. `chance` is relative: the
 * wheel makes each field as wide as its share of all of them. `tier` sets
 * how big the celebration is, `fill` the color ('gold' for the shining one).
 *
 * music-hub's chances: 500 coins 27.5, 2,500 coins 8, 5,000 coins 5, 7,500
 * coins 4, 3 respins 4 and Nothing 18.5. Its other fields (Pressing Item
 * 17.5, Mystery Vinyl 12.5, Exclusive 3) are left out, so everything else
 * comes up half as often again.
 *
 * 500 coins and Nothing are there twice, half as wide each, so every big
 * prize sits between two small fields.
 */
export const PRIZES = [
  { id: 'coins-500-a', coins: 500, chance: 13.75, tier: 'common', fill: 'var(--color-purple-800)' },
  { id: 'coins-7500', coins: 7500, chance: 4, tier: 'jackpot', fill: 'gold' },
  { id: 'nothing-a', label: 'Nothing', chance: 9.25, tier: 'none', fill: 'var(--color-black)' },
  { id: 'coins-5000', coins: 5000, chance: 5, tier: 'epic', fill: 'var(--color-purple-400)' },
  { id: 'coins-500-b', coins: 500, chance: 13.75, tier: 'common', fill: 'var(--color-purple-800)' },
  { id: 'respins', label: '3 Respins', respins: 3, chance: 4, tier: 'rare', fill: 'var(--color-purple-300)' },
  { id: 'nothing-b', label: 'Nothing', chance: 9.25, tier: 'none', fill: 'var(--color-black)' },
  { id: 'coins-2500', coins: 2500, chance: 8, tier: 'rare', fill: 'var(--color-violet)' },
];
