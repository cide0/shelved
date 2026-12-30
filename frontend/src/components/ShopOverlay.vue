<script setup lang="ts">
// Everything that can be bought. The price is the button. The slim card with the wheel is at the top, and the wide one with
// the random cover follows. Below them are the categories: the extras, the shelves and the decorations. Each of them starts
// with the lowest price, and sorts its items by itself. Only the oak shelf, which everybody has, comes before all other
// shelves.
import { computed, onMounted, reactive, ref, useId } from 'vue'
import { decorationKinds, decorationNames, type DecorationKind } from '../../../shared/decorations.ts'
import { plainShelf, type Extension, type ShelfType, type SoldType } from '../../../shared/shelf.ts'
import { prices } from '../../../shared/shop.ts'
import dogCard from '../assets/dog-card.webp'
import { formatCoins } from '../coins.ts'
import { drawingOf, isAllUnboxed, loadCollection, loadPatterns, patternCount, unboxedCount } from '../covers.ts'
import {
  buyDecoration,
  buyDog,
  buySection,
  buyTop,
  buyType,
  changeType,
  loadOwnShelf,
  ownShelf,
  placeExtension,
  putDecorationAway,
  putDogAway,
  putExtensionAway,
  shelfNews,
  whyInUse,
  type ShelfNews,
} from '../ownShelf.ts'
import { useSending } from '../sending.ts'
import { buySpin, countdown, isFree, loadSpins, spinsLeft } from '../spins.ts'
import AppButton from './AppButton.vue'
import AppOverlay from './AppOverlay.vue'
import CoinBalance from './CoinBalance.vue'
import DecorationPicture from './DecorationPicture.vue'
import InUse from './InUse.vue'
import PriceButton from './PriceButton.vue'
import ShelfPicture from './ShelfPicture.vue'
import WheelPicture from './WheelPicture.vue'

const emit = defineEmits<{
  close: []
  /** Shows the box with a random cover, which is only paid for when it is opened. */
  unbox: []
  /** Opens the wheel, for a spin that was waiting or was just bought. */
  spin: []
}>()

const headingId = useId()

/** A few of the patterns, only to look at. */
const examples = ['zigzag-mint-1', 'cutouts-coral-1', 'mountains-sunset-1'].map((pattern, id) => ({
  cover: { id, pattern },
  pages: null,
  height: 180,
}))

onMounted(() => {
  void loadPatterns()
  void loadCollection()
  // It may have changed on another device, and is not known yet on the shelf of a friend.
  void loadOwnShelf()
  void loadSpins()
})

const spin = reactive(
  useSending(async () => {
    const errors = await buySpin()
    if (!errors) emit('spin')
    return errors
  }),
)

/** Something about the own shelf, which then shows it. One of them at a time, as most of them close the shop. */
type Task = ShelfType | Extension | 'dog' | DecorationKind
const isExtension = (task: Task): task is Extension => task === 'section' || task === 'top'
const isDecoration = (task: Task): task is DecorationKind => decorationKinds.some((kind) => kind === task)
const task = ref<Task>()
/** Puts it away instead of buying it. The shop stays open, so that it can be placed again. */
let isPuttingAway = false
/** Places an extension that is put away. */
let isPlacing = false
const changing = reactive(
  useSending(async () => {
    const chosen = task.value!
    if (isPuttingAway) {
      if (isExtension(chosen)) return putExtensionAway(chosen)
      return isDecoration(chosen) ? putDecorationAway(ownOf(chosen, true).at(-1)!) : putDogAway()
    }
    if (isPlacing && isExtension(chosen)) return placeExtension(chosen, show)
    if (isDecoration(chosen)) return buyDecoration(chosen, (decoration) => show({ decoration }))
    if (chosen === 'top') return buyTop((top) => show({ top }))
    if (chosen === 'dog') {
      const errors = await buyDog()
      if (!errors) show('dog')
      return errors
    }
    const isOwned = chosen === 'oak' || ownShelf.value?.owned.some((type) => type === chosen)
    const errors = await (chosen === 'section' ? buySection() : isOwned ? changeType(chosen) : buyType(chosen as SoldType))
    if (!errors) show(chosen === 'section' ? 'section' : 'type')
    return errors
  }),
)
function start(chosen: Task, isAway = false) {
  if (changing.sending) return
  task.value = chosen
  isPuttingAway = false
  isPlacing = isAway
  void changing.send()
}
async function putAway(chosen: DecorationKind | Extension | 'dog', event: MouseEvent) {
  if (changing.sending) return
  const card = (event.currentTarget as HTMLElement).closest('section')!
  task.value = chosen
  isPuttingAway = true
  await changing.send()
  // The button is gone when there is nothing left to put away, or gray when nothing more can be put away.
  if (document.activeElement === document.body || document.activeElement?.matches(':disabled')) card.querySelector<HTMLElement>('button:enabled')?.focus()
}

function show(news: ShelfNews) {
  shelfNews.value = news
  emit('close')
}

/** The ids of those that are on the shelf, or that are put away and can be placed again for free. The newest is the last. */
const ownOf = (kind: DecorationKind, isPlaced: boolean) =>
  (ownShelf.value?.decorations ?? []).flatMap((one) => (one.kind === kind && Boolean(one.place) === isPlaced ? [one.id] : []))
/** On a narrow card, it only breaks between the two. */
const stateOf = (placed: number, away: number) =>
  [placed && `${placed}\u00A0placed`, away && `${away}\u00A0put\u00A0away`].filter(Boolean).join(', ')
const stored = computed(() =>
  decorationKinds.map((kind) => {
    const placed = ownOf(kind, true)
    const away = ownOf(kind, false)
    return { kind, name: decorationNames[kind], placed, away, state: stateOf(placed.length, away.length) }
  }),
)
const extensions = computed(() => {
  const { sections = 0, tops = [], sectionsAway = 0, topsAway = 0 } = ownShelf.value ?? {}
  const cardOf = (kind: Extension, placed: number, away: number) => ({
    placed,
    away,
    state: stateOf(placed, away),
    /** Why none can be put away right now. */
    problem: placed ? whyInUse(kind) : undefined,
  })
  return {
    section: cardOf('section', sections, sectionsAway),
    top: cardOf('top', tops.reduce((sum, length) => sum + length, 0), topsAway),
  }
})

/** The lowest price first. Items with the same price keep their order. */
const byPrice = <T,>(items: readonly T[], priceOf: (item: T) => number) => [...items].sort((a, b) => priceOf(a) - priceOf(b))

const extras = byPrice(
  [
    { item: 'section', name: 'Shelf side extension', side: 'side', books: 25 },
    { item: 'top', name: 'Shelf top extension', side: 'top', books: 10 },
  ] as const,
  ({ item }) => prices[item],
)
/** The dog has a card of its own. */
const decorations = computed(() => byPrice([...stored.value, { kind: 'dog' } as const], ({ kind }) => prices[kind]))

const color = computed(() => (ownShelf.value ?? plainShelf).color)
/** The oak one is only here to switch back to it. */
const types = computed(() => {
  const owned: SoldType[] = ownShelf.value?.owned ?? []
  const used = ownShelf.value?.type
  const sold = [
    { type: 'dark', name: 'Dark wooden shelf', isOwned: owned.includes('dark') },
    { type: 'plastic', name: 'Plastic shelf', isOwned: owned.includes('plastic') },
  ] as const
  const list = [
    ...(owned.length ? [{ type: 'oak', name: 'Oak shelf', isOwned: true } as const] : []),
    ...byPrice(sold, ({ type }) => prices[type]),
  ]
  return list.map((shelf) => ({ ...shelf, isUsed: shelf.isOwned && shelf.type === used }))
})
</script>

<template>
  <AppOverlay title="Shop" size="wide" @close="emit('close')">
    <template #beside-title><CoinBalance class="balance" /></template>
    <div class="shop">
      <div class="top">
        <section class="spin">
          <WheelPicture class="wheel" />
          <div>
            <h3>Wheel of Fortune</h3>
            <!-- Empty until the spins are known. The countdown is not read out every second. -->
            <p>
              <template v-if="spinsLeft > 1">{{ spinsLeft }} spins are waiting</template>
              <template v-else-if="spinsLeft">{{ isFree ? 'Your free spin is ready' : 'A spin is waiting' }}</template>
              <template v-else-if="countdown">Next free spin in <span class="time">{{ countdown }}</span></template>
            </p>
          </div>
          <PriceButton v-if="!spinsLeft && countdown" :price="prices.spin" :disabled="spin.sending" @click="spin.send()">
            <span class="hidden">Wheel spin, </span>
          </PriceButton>
          <AppButton v-else :disabled="!spinsLeft" @click="emit('spin')">
            Spin<span class="hidden">, Wheel of Fortune</span>
          </AppButton>
          <p v-if="spin.errors.form" class="error" role="alert">{{ spin.errors.form }}</p>
        </section>
        <section class="covers">
          <div class="fan" aria-hidden="true">
            <i v-for="example in examples" :key="example.cover.id" :style="{ '--drawing': drawingOf(example, 'front') }" />
          </div>
          <div class="text">
            <h3>Random cover</h3>
            <p>
              <template v-if="unboxedCount !== undefined && patternCount">
                {{ formatCoins(unboxedCount) }} of {{ formatCoins(patternCount) }} unboxed
              </template>
            </p>
            <PriceButton
              :price="prices.cover"
              :disabled="isAllUnboxed"
              @click="emit('unbox')"
            >
              <span class="hidden">Random cover, </span>
            </PriceButton>
          </div>
        </section>
      </div>
      <section class="category" :aria-labelledby="`${headingId}-extras`">
        <h3 :id="`${headingId}-extras`">Extras</h3>
        <div class="items">
          <section v-for="extra in extras" :key="extra.item" class="item">
            <div class="picture" aria-hidden="true"><ShelfPicture type="oak" :more="extra.side" /></div>
            <div>
              <h4>{{ extra.name }}</h4>
              <p>Room for {{ extra.books }} more books</p>
              <p v-if="extensions[extra.item].state" aria-live="polite">{{ extensions[extra.item].state }}</p>
            </div>
            <!-- The backend may have just said the same below. -->
            <p v-if="extensions[extra.item].problem && !(task === extra.item && changing.errors.form)">
              {{ extensions[extra.item].problem }}
            </p>
            <div class="pair">
              <AppButton
                v-if="extensions[extra.item].away"
                variant="outlined"
                :disabled="changing.sending"
                @click="start(extra.item, true)"
              >
                Place it<span class="hidden">, {{ extra.name }}</span>
              </AppButton>
              <AppButton
                v-if="extensions[extra.item].placed"
                variant="outlined"
                :disabled="changing.sending || Boolean(extensions[extra.item].problem)"
                @click="putAway(extra.item, $event)"
              >
                Put away<span class="hidden">, {{ extra.name }}</span>
              </AppButton>
              <PriceButton :price="prices[extra.item]" :disabled="changing.sending" @click="start(extra.item)">
                <span class="hidden">{{ extra.name }}, </span>
              </PriceButton>
            </div>
            <p v-if="task === extra.item && changing.errors.form" class="error" role="alert">{{ changing.errors.form }}</p>
          </section>
        </div>
      </section>
      <section class="category" :aria-labelledby="`${headingId}-shelves`">
        <h3 :id="`${headingId}-shelves`">Shelves</h3>
        <div class="items">
          <section v-for="{ type, name, isOwned, isUsed } in types" :key="type" class="item">
            <div class="picture" aria-hidden="true"><ShelfPicture :type="type" :color="color" /></div>
            <div>
              <h4>{{ name }}</h4>
              <p v-if="type === 'plastic' && !isOwned">In any color you like</p>
              <p v-else-if="type === 'plastic' && isUsed">In use</p>
            </div>
            <!-- Gray until it is known what the user already has. -->
            <PriceButton
              v-if="type !== 'oak' && !isOwned"
              :price="prices[type]"
              :disabled="changing.sending || !ownShelf"
              @click="start(type)"
            >
              <span class="hidden">{{ name }}, </span>
            </PriceButton>
            <AppButton v-else-if="type === 'plastic' && isUsed" variant="outlined" @click="show('color')">
              Change color<span class="hidden">, {{ name }}</span>
            </AppButton>
            <InUse v-else-if="isUsed" />
            <AppButton v-else variant="outlined" :disabled="changing.sending" @click="start(type)">
              Use<span class="hidden">, {{ name }}</span>
            </AppButton>
            <p v-if="task === type && changing.errors.form" class="error" role="alert">{{ changing.errors.form }}</p>
          </section>
        </div>
      </section>
      <section class="category" :aria-labelledby="`${headingId}-decorations`">
        <h3 :id="`${headingId}-decorations`">Decorations</h3>
        <div class="items">
          <template v-for="one in decorations" :key="one.kind">
            <section v-if="one.kind === 'dog'" class="item">
              <div class="picture" aria-hidden="true"><img class="dog" :src="dogCard" alt="" draggable="false" /></div>
              <div>
                <h4>Wiener dog</h4>
                <p aria-live="polite">{{ !ownShelf?.dog ? 'With its own bed' : ownShelf.dog.away ? 'Put away' : 'Placed' }}</p>
              </div>
              <!-- Gray until it is known whether the user already has it. -->
              <PriceButton
                v-if="!ownShelf?.dog"
                :price="prices.dog"
                :disabled="changing.sending || !ownShelf"
                @click="start('dog')"
              >
                <span class="hidden">Wiener dog, </span>
              </PriceButton>
              <AppButton
                v-else-if="ownShelf.dog.away"
                variant="outlined"
                :disabled="changing.sending"
                @click="show('dog')"
              >
                Place it<span class="hidden">, Wiener dog</span>
              </AppButton>
              <AppButton v-else variant="outlined" :disabled="changing.sending" @click="putAway('dog', $event)">
                Put away<span class="hidden">, Wiener dog</span>
              </AppButton>
              <p v-if="task === 'dog' && changing.errors.form" class="error" role="alert">{{ changing.errors.form }}</p>
            </section>
            <section v-else class="item">
              <div class="picture" aria-hidden="true"><DecorationPicture class="decoration" :kind="one.kind" /></div>
              <div>
                <h4>{{ one.name }}</h4>
                <p v-if="one.state" aria-live="polite">{{ one.state }}</p>
              </div>
              <div class="pair">
                <AppButton
                  v-if="one.away.length"
                  variant="outlined"
                  :disabled="changing.sending"
                  @click="show({ decoration: one.away[0]! })"
                >
                  Place it<span class="hidden">, {{ one.name }}</span>
                </AppButton>
                <AppButton
                  v-if="one.placed.length"
                  variant="outlined"
                  :disabled="changing.sending"
                  @click="putAway(one.kind, $event)"
                >
                  Put away<span class="hidden">, {{ one.name }}</span>
                </AppButton>
                <PriceButton :price="prices[one.kind]" :disabled="changing.sending" @click="start(one.kind)">
                  <span class="hidden">{{ one.name }}, </span>
                </PriceButton>
              </div>
              <p v-if="task === one.kind && changing.errors.form" class="error" role="alert">{{ changing.errors.form }}</p>
            </section>
          </template>
        </div>
      </section>
    </div>
  </AppOverlay>
</template>

<style scoped>
.balance {
  margin-left: auto;
}

.shop {
  display: grid;
  gap: 32px;
  grid-template-columns: minmax(0, 1fr);
}

/* The wheel and the random cover are as close to each other as the cards of a category. */
.top {
  display: grid;
  gap: 16px;
  grid-template-columns: minmax(0, 1fr);
}

.category {
  display: grid;
  gap: 14px;
  grid-template-columns: minmax(0, 1fr);
}

/* Three cards in a row. With six columns, two cards can also share a row. */
.items {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(6, minmax(0, 1fr));
}

h3,
h4,
p {
  margin: 0;
}

h3 {
  font-size: 1.25rem;
  font-weight: 800;
  letter-spacing: -0.01em;
  line-height: 1.3;
}

h4 {
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.3;
}

p {
  min-height: 1lh;
  color: var(--color-text-muted);
  font-size: 0.875rem;
  line-height: 1.35;
}

.shop button {
  min-height: 44px;
}

/* Slim, so that the random cover can be seen below it on phones too. Its button is as wide as the one there. */
.spin {
  display: grid;
  align-items: center;
  padding: 12px 24px 12px 16px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  column-gap: 14px;
  grid-template-columns: auto minmax(0, 1fr) calc(50% - 12px);
}

.wheel {
  width: 56px;
  height: 58px;
}

/* The digits are equally wide, and the time only breaks as a whole, so that nothing moves every second. */
.time {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.spin .error {
  margin-top: 4px;
  grid-column: 2 / -1;
}

.covers {
  display: grid;
  overflow: hidden;
  border-radius: 12px;
  background: var(--color-surface-raised);
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.covers .text {
  display: flex;
  min-width: 0;
  flex-direction: column;
  justify-content: center;
  padding: 20px 24px 20px 8px;
  gap: 4px;
}

.covers button {
  margin-top: 14px;
}

.fan {
  position: relative;
  height: 184px;
}

.fan i {
  --light: var(--color-text);
  --dark: var(--color-shadow);

  position: absolute;
  top: 26px;
  left: calc(50% - 44px);
  width: 88px;
  height: 132px;
  border-radius: 9% 5px 5px 9% / 2.6% 5px 5px 2.6%;
  background:
    linear-gradient(
      90deg,
      color-mix(in srgb, var(--dark) 50%, transparent),
      color-mix(in srgb, var(--dark) 12%, transparent) 2.5%,
      color-mix(in srgb, var(--light) 30%, transparent) 5%,
      color-mix(in srgb, var(--light) 8%, transparent) 7.5%,
      color-mix(in srgb, var(--dark) 34%, transparent) 9%,
      color-mix(in srgb, var(--light) 16%, transparent) 11%,
      transparent 17%
    ),
    var(--drawing, none) 0 0 / 100% 100%,
    var(--color-surface-hover);
  box-shadow: 0 10px 22px color-mix(in srgb, var(--dark) 50%, transparent);
}

.fan i:nth-child(1) {
  transform: translateX(-58px) rotate(-11deg);
}

.fan i:nth-child(2) {
  transform: translateX(58px) rotate(11deg);
}

.fan i:nth-child(3) {
  transform: translateY(-4px);
}

/* One card around everything that belongs to an item. The pictures have some empty space at the top themselves. */
.item {
  display: flex;
  min-width: 0;
  flex-direction: column;
  padding: 6px 14px 14px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  gap: 10px;
  grid-column: span 2;
}

/* All buttons of a row are at the same height. */
.item button {
  margin-top: auto;
  padding-inline: 10px;
}

/* Not wider in a wide card, as the sign for the colors is at its edge. */
.picture {
  display: grid;
  width: min(200px, 100%);
  height: 132px;
  align-self: center;
  grid-template-columns: minmax(0, 1fr);
  place-items: center;
}

.decoration {
  width: min(190px, 100%);
  height: 108px;
}

/* The bed is much wider than high. */
.dog {
  width: min(150px, 90%);
}

/* Two buttons stand next to each other, or below each other where the card is too narrow for that. */
.pair {
  display: flex;
  flex-wrap: wrap;
  margin-top: auto;
  gap: 8px;
}

.pair button {
  min-width: 0;
  flex: 1 1 auto;
  margin: 0;
  white-space: nowrap;
}

.error {
  color: var(--color-danger);
}

@container (min-width: 560px) {
  /* Two cards in the last row share all of it. */
  .item:nth-last-child(2):nth-child(3n + 1),
  .item:last-child:nth-child(3n + 2) {
    grid-column: span 3;
  }

  /* A card that is alone in the last row takes all of it, and looks like the one at the top. */
  .item:last-child:nth-child(3n + 1) {
    display: grid;
    grid-column: 1 / -1;
    grid-template: 1fr 1fr / repeat(2, minmax(0, 1fr));
    padding: 6px 24px 6px 0;

    > * {
      grid-column: 2;
    }

    > .picture {
      width: 150px;
      grid-area: 1 / 1 / 3;
      justify-self: center;
    }

    > .picture + div {
      align-self: end;
    }

    > button {
      margin: 0;
      align-self: start;
    }
  }
}

@container (max-width: 559px) {
  /* A little wider than in other overlays, so that most texts fit into one line. */
  .shop {
    margin-inline: -8px;
    gap: 28px;
  }

  .category {
    gap: 12px;
  }

  .top,
  .items {
    gap: 10px;
  }

  .items {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .item {
    padding: 6px 10px 10px;
    grid-column: span 1;
  }

  .item:last-child:nth-child(2n + 1) {
    grid-column: 1 / -1;
    text-align: center;

    > .picture {
      width: 150px;
    }
  }

  .item button {
    padding-inline: 6px;
  }

  /* The button is below the text here, and the wheel next to both. Even on narrow phones, the countdown fits into one line. */
  .spin {
    padding: 12px;
    column-gap: 12px;
    grid-template-columns: auto minmax(0, 1fr);

    > .wheel {
      width: 66px;
      height: 68px;
      grid-row: span 2;
    }

    > button {
      margin-top: 8px;
    }

    > .error {
      margin-top: 8px;
      grid-column: 1 / -1;
    }
  }

  .covers {
    grid-template-columns: minmax(0, 1fr);
  }

  .covers .text {
    padding: 4px 16px 16px;
    text-align: center;
  }

  .fan {
    height: 172px;
  }

  .picture {
    height: 120px;
  }
}

/* So that "Wheel of Fortune" and "Change color" stay in one line. */
@container (max-width: 320px) {
  .spin > .wheel {
    width: 60px;
    height: 62px;
  }

  .item button {
    padding-inline: 2px;
    font-size: 0.875rem;
  }
}
</style>
