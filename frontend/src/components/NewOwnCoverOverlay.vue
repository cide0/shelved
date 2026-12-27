<script setup lang="ts">
// Shows a cover that was just made, when the animation of making it can't be shown.
import { onMounted, useTemplateRef } from 'vue'
import type { FormErrors } from '../../../shared/accounts.ts'
import type { BoughtCover } from '../../../shared/shop.ts'
import AppOverlay from './AppOverlay.vue'
import BoxedBook from './BoxedBook.vue'
import NewCoverButtons from './NewCoverButtons.vue'

defineProps<{
  cover: BoughtCover
  title: string
  author: string
  use?: () => Promise<FormErrors | undefined>
}>()
const emit = defineEmits<{ later: [] }>()

const buttons = useTemplateRef('buttons')
onMounted(() => buttons.value!.focus())
</script>

<template>
  <AppOverlay title="Your new cover" size="small" @close="buttons!.keep()">
    <div class="shown"><BoxedBook class="swaying" :cover="cover" :title="title" :author="author" /></div>
    <template #footer>
      <NewCoverButtons ref="buttons" class="footer" :use="use" @later="emit('later')" />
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
  padding: 0 24px 24px;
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
