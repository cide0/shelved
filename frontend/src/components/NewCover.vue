<script setup lang="ts">
// Part of the form for typing in a book: the user can unbox or make a cover for it, but doesn't have to.
import { computed, onMounted, reactive, ref } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import { prices, type BoughtCover } from '../../../shared/shop.ts'
import { isAllUnboxed, loadCollection, nameOf } from '../covers.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'
import CoverPicture from './CoverPicture.vue'
import PriceButton from './PriceButton.vue'
import UnboxOverlay from './UnboxOverlay.vue'

const { book, create } = defineProps<{
  book: { title: string; author: string }
  /** Opens the page on which the user makes a cover for it. */
  create: () => Promise<FormErrors | undefined>
}>()
const cover = defineModel<BoughtCover>()
const creating = reactive(useSending(() => create()))

onMounted(loadCollection)

const unboxing = ref(false)
async function use(unboxed: BoughtCover) {
  cover.value = unboxed
  unboxing.value = false
  return undefined
}

const shown = computed(() => {
  // The colors are only needed until the pattern can be drawn.
  const plain = { pages: null, height: 180, spineColor: '', textColor: '' }
  return { ...plain, title: book.title.trim(), author: book.author.trim(), cover: cover.value }
})
</script>

<template>
  <div class="cover" role="group" aria-label="Cover">
    <span class="label" aria-hidden="true">Cover</span>
    <div class="row">
      <CoverPicture v-if="cover" class="picture" :book="shown" />
      <div class="side">
        <span v-if="cover" class="name" role="status">{{ nameOf(cover) }}</span>
        <div class="buttons">
          <PriceButton
            variant="outlined"
            :price="prices.cover"
            :disabled="isAllUnboxed"
            @click="unboxing = true"
          >
            {{ cover ? 'Unbox another' : 'Unbox a cover' }}
          </PriceButton>
          <!-- It is only paid for on the page that this opens, but nobody shall make a cover that they can't have. -->
          <PriceButton
            variant="outlined"
            :price="prices.design"
            :disabled="creating.sending"
            @click="creating.send()"
          >
            {{ cover ? 'Create another' : 'Create a cover' }}
          </PriceButton>
          <AppButton v-if="cover" variant="outlined" @click="cover = undefined">Remove</AppButton>
        </div>
        <p v-if="creating.errors.form" role="alert">{{ creating.errors.form }}</p>
      </div>
    </div>
    <UnboxOverlay v-if="unboxing" :book="book" :use="use" @close="unboxing = false" @later="unboxing = false" />
  </div>
</template>

<style scoped>
.label {
  display: block;
  margin-bottom: 6px;
  font-size: 0.875rem;
  font-weight: 600;
  line-height: 1.2;
}

.row {
  display: flex;
  align-items: center;
  gap: 16px;
}

.picture {
  width: 84px;
  flex: none;
}

.side {
  display: grid;
  min-width: 0;
  gap: 10px;
}

.name {
  font-weight: 600;
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.buttons button {
  padding-inline: 18px;
}

p {
  margin: 0;
  color: var(--color-danger);
  font-size: 0.875rem;
  line-height: 1.2;
}

@container (max-width: 400px) {
  .row {
    gap: 14px;
  }

  .picture {
    width: 72px;
  }

  .picture + .side button {
    padding-inline: 10px;
  }
}
</style>
