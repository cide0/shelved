<script setup lang="ts">
// Shows a cover that was just made, and offers to put it on the book that it was made for.
import { onMounted, reactive, useTemplateRef } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import type { BoughtCover } from '../../../shared/shop.ts'
import { useSending } from '../sending.ts'
import AppButton from './AppButton.vue'
import AppOverlay from './AppOverlay.vue'
import BoxedBook from './BoxedBook.vue'

const { use } = defineProps<{
  cover: BoughtCover
  title: string
  author: string
  /** Puts it on the book, if there is one. */
  use?: () => Promise<FormErrors | undefined>
}>()
const emit = defineEmits<{
  /** The cover stays in the collection, and is not on the book yet. */
  later: []
}>()

const using = reactive(useSending(async () => use!()))
const buttons = useTemplateRef('buttons')
onMounted(() => buttons.value!.querySelector('button')!.focus({ preventScroll: true }))
</script>

<template>
  <AppOverlay title="Your new cover" size="small" @close="using.sending || emit('later')">
    <div class="shown"><BoxedBook class="swaying" :cover="cover" :title="title" :author="author" /></div>
    <template #footer>
      <div class="footer">
        <p v-if="using.errors.form" class="problem" role="alert">{{ using.errors.form }}</p>
        <p v-if="!use">Take a book off your shelf and choose “Change cover” to use it.</p>
        <div ref="buttons" class="buttons">
          <template v-if="use">
            <AppButton :disabled="using.sending" @click="using.send()">Put it on the book</AppButton>
            <AppButton variant="outlined" :disabled="using.sending" @click="emit('later')">Keep for later</AppButton>
          </template>
          <AppButton v-else @click="emit('later')">Done</AppButton>
        </div>
      </div>
    </template>
  </AppOverlay>
</template>

<style scoped>
.shown {
  display: grid;
  overflow: clip;
  padding: 20px 0;
  place-items: center;
}

.footer {
  display: grid;
  padding: 0 24px 24px;
  gap: 16px;
}

p {
  margin: 0;
  color: var(--color-text-muted);
  font-size: 0.9375rem;
  line-height: 1.4;
  text-align: center;
  text-wrap: balance;
}

.problem {
  color: var(--color-danger);
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.buttons button {
  flex: 1 1 auto;
  padding-inline: 18px;
}

/* Phones that are held sideways: the whole book can be seen without scrolling. */
@media (max-height: 500px) {
  .shown {
    padding: 0;
  }

  .shown > * {
    zoom: max(0.4, min(1, (100dvh - 240px) / 258px));
  }
}
</style>
