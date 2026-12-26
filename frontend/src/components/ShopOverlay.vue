<script setup lang="ts">
// Everything that can be bought. The price is the button. Later steps add more cards below the wide one.
import { onMounted, reactive } from 'vue'
import { prices } from '../../../shared/shop.ts'
import { formatCoins } from '../coins.ts'
import { collection, drawingOf, loadCollection, loadPatterns, patternCount } from '../covers.ts'
import { useSending } from '../sending.ts'
import { buySpin } from '../spins.ts'
import AppOverlay from './AppOverlay.vue'
import CoinBalance from './CoinBalance.vue'
import PriceButton from './PriceButton.vue'
import WheelPicture from './WheelPicture.vue'

const emit = defineEmits<{
  close: []
  /** Shows the box with a random cover, which is only paid for when it is opened. */
  unbox: []
  /** A spin is bought. */
  spin: []
}>()

/** A few of the patterns, only to look at. */
const examples = ['zigzag-mint-1', 'cutouts-coral-1', 'mountains-sunset-1'].map((pattern, id) => ({
  cover: { id, pattern },
  pages: null,
  height: 180,
}))

onMounted(() => {
  void loadPatterns()
  void loadCollection()
})

const spin = reactive(
  useSending(async () => {
    const errors = await buySpin()
    if (!errors) emit('spin')
    return errors
  }),
)
</script>

<template>
  <AppOverlay title="Shop" size="wide" @close="emit('close')">
    <template #beside-title><CoinBalance class="balance" /></template>
    <div class="shop">
      <section class="covers">
        <div class="fan" aria-hidden="true">
          <i v-for="example in examples" :key="example.cover.id" :style="{ '--drawing': drawingOf(example, 'front') }" />
        </div>
        <div class="text">
          <h3>Random cover</h3>
          <p>
            <template v-if="collection && patternCount">
              {{ formatCoins(collection.length) }} of {{ formatCoins(patternCount) }} unboxed
            </template>
          </p>
          <PriceButton
            :price="prices.cover"
            :disabled="patternCount !== undefined && collection?.length === patternCount"
            @click="emit('unbox')"
          >
            <span class="hidden">Random cover, </span>
          </PriceButton>
        </div>
      </section>
      <section class="item">
        <div class="picture" aria-hidden="true"><WheelPicture /></div>
        <h3>Wheel spin</h3>
        <PriceButton :price="prices.spin" :disabled="spin.sending" @click="spin.send()">
          <span class="hidden">Wheel spin, </span>
        </PriceButton>
        <p v-if="spin.errors.form" class="error" role="alert">{{ spin.errors.form }}</p>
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
  gap: 24px 16px;
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

h3,
p {
  margin: 0;
}

h3 {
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

.covers {
  display: grid;
  overflow: hidden;
  border-radius: 12px;
  background: var(--color-surface-raised);
  grid-column: 1 / -1;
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

.covers h3 {
  font-size: 1.25rem;
  font-weight: 800;
  letter-spacing: -0.01em;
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

.item {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 10px;
}

/* All buttons of a row are at the same height. */
.item button {
  margin-top: auto;
}

.picture {
  display: grid;
  height: 132px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  place-items: center;
}

.error {
  color: var(--color-danger);
}

@container (max-width: 559px) {
  .shop {
    gap: 22px 12px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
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
</style>
