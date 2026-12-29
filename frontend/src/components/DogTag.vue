<script setup lang="ts">
// The name of the dog close above its back, which looks like the box with the title of a book. It is not a part of the
// shelf, so it has the same size at every zoom.
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue'

const { name, hint, x, y, highY, room, edges } = defineProps<{
  /** Without one, it says how to give the dog a name. */
  name?: string
  hint: string
  /** The middle of its lower edge on the screen. */
  x: number
  y: number
  /** Its lower edge if it is too wide for the room between the tail and the head. */
  highY: number
  room: number
  /** The part of the screen that shows the shelf. It never leaves it. */
  edges: DOMRect
}>()

const box = useTemplateRef('box')
const width = ref(0)
const measure = () => void (width.value = box.value!.offsetWidth)
onMounted(measure)
watch([() => name, () => hint, () => edges.width], measure, { flush: 'post' })

const lowest = computed(() => {
  const half = width.value / 2
  // At the edge of the screen, it is not in the middle of the dog.
  const aside = Math.max(edges.left + 8 + half - x, x - (edges.right - 8 - half), 0)
  const fits = aside + half <= room / 2
  return Math.min(fits ? y : Math.min(y, highY), edges.bottom - 8)
})
</script>

<template>
  <Teleport to="body">
    <!-- Screen readers find the name on the button that pets the dog. -->
    <p
      ref="box"
      class="tag"
      :class="{ hint: !name }"
      aria-hidden="true"
      dir="auto"
      :style="{
        '--x': `${x}px`,
        '--y': `${lowest}px`,
        '--left': `${edges.left + 8}px`,
        '--right': `${edges.right - 8}px`,
        '--top': `${edges.top + 8}px`,
      }"
    >
      {{ name || hint }}
    </p>
  </Teleport>
</template>

<style scoped>
.tag {
  position: fixed;
  top: var(--y);
  left: var(--x);
  width: max-content;
  max-width: min(280px, var(--right) - var(--left));
  margin: 0;
  padding: 8px 16px;
  border-radius: 12px;
  background: var(--color-surface-raised);
  box-shadow: 0 16px 40px color-mix(in srgb, var(--color-shadow) 60%, transparent);
  font-weight: 700;
  line-height: 1.4;
  overflow-wrap: anywhere;
  pointer-events: none;
  text-align: center;
  text-wrap: balance;
  /* In the middle of the dog, if there is room. 100% is the size of the box. */
  translate: clamp(var(--left) - var(--x), -50%, var(--right) - var(--x) - 100%) max(-100%, var(--top) - var(--y));
}

.hint {
  color: var(--color-text-muted);
  font-size: 0.875rem;
  font-weight: 600;
}
</style>
