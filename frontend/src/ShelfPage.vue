<script setup lang="ts">
import { useTemplateRef } from 'vue'
import MenuBar from './components/MenuBar.vue'
import OakShelf from './components/OakShelf.vue'
import ZoomArea from './components/ZoomArea.vue'

const area = useTemplateRef('area')
</script>

<template>
  <!-- A pinch on a trackpad arrives as a wheel with Ctrl. It only zooms the shelf, never the page. -->
  <div class="page" @wheel.ctrl.prevent>
    <MenuBar @home="area?.showWhole()" />
    <main>
      <div class="row">
        <h1>Your shelf</h1>
      </div>
      <ZoomArea ref="area" class="view">
        <OakShelf />
      </ZoomArea>
    </main>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  height: 100dvh;
  min-height: 240px;
  flex-direction: column;
  /* Fingers do not zoom the page either. */
  touch-action: pan-x pan-y;
}

main {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
  margin: 0 8px 8px;
  overflow: hidden;
  border-radius: 12px;
  background: var(--color-surface);
}

.row {
  display: flex;
  min-height: 48px;
  align-items: center;
  margin: 24px 28px 16px;
}

h1 {
  margin: 0;
  font-size: 1.75rem;
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.1;
}

.view {
  flex: 1;
}

@media (max-width: 759px), (max-height: 500px) {
  .row {
    min-height: 0;
    justify-content: center;
    margin: 20px 16px 12px;
  }

  h1 {
    font-size: 1.5rem;
  }
}

@media (max-height: 500px) {
  .row {
    margin-block: 10px 6px;
  }
}
</style>
