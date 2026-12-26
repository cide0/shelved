<script setup lang="ts">
// Part of the form for typing in a book: the user can unbox a cover for it, but doesn't have to.
import { computed, onMounted, ref } from 'vue'
import { prices, type UnboxedCover } from '../../../shared/shop.ts'
import { collection, loadCollection, patternCount, patternOf } from '../covers.ts'
import AppButton from './AppButton.vue'
import CoverPicture from './CoverPicture.vue'
import PriceButton from './PriceButton.vue'
import UnboxOverlay from './UnboxOverlay.vue'

const { book } = defineProps<{ book: { title: string; author: string } }>()
const cover = defineModel<UnboxedCover>()

onMounted(loadCollection)

const unboxing = ref(false)
async function use(unboxed: UnboxedCover) {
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
        <span v-if="cover" class="name" role="status">{{ patternOf(cover)?.name }}</span>
        <div class="buttons">
          <PriceButton
            variant="outlined"
            :price="prices.cover"
            :disabled="patternCount !== undefined && collection?.length === patternCount"
            @click="unboxing = true"
          >
            {{ cover ? 'Unbox another' : 'Unbox a cover' }}
          </PriceButton>
          <AppButton v-if="cover" variant="outlined" @click="cover = undefined">Remove</AppButton>
        </div>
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
