<script setup lang="ts">
// Finds out how many quotes and notes fit on each page. For that, it has all of them on one invisible long page.
import { onMounted, onUnmounted, useTemplateRef, watch } from 'vue'
import type { Entries } from '../../../shared/entries.ts'
import type { Layout } from '../opening/layout.ts'
import { fillPages, type EntriesPage, type Measured } from '../opening/pages.ts'
import BookSection from './BookSection.vue'

const { entries, layout, readOnly } = defineProps<{
  entries: Entries
  layout: Layout
  /** For the book of a friend, which has no section for notes. */
  readOnly: boolean
}>()
const emit = defineEmits<{ filled: [pages: EntriesPage[]] }>()

const sections = useTemplateRef('sections')
const kinds = readOnly ? (['quote'] as const) : (['quote', 'note'] as const)

const heightOf = (element: Element) => element.getBoundingClientRect().height

function measure(section: HTMLElement): Measured {
  const [heading, ...rest] = section.children as unknown as HTMLElement[]
  const end = rest.pop()!
  return {
    heading: heightOf(heading!),
    entries: rest.map(heightOf),
    end: heightOf(end),
    shrink: (index, room) => {
      const entry = rest[index]!
      let size = 1
      let height
      // Not smaller than the small texts of the app.
      do {
        size = Math.round(size * 100 - 4) / 100
        entry.style.setProperty('--size', `${size}`)
        height = heightOf(entry)
      } while (height > room && size > 0.8)
      entry.style.setProperty('--size', '1')
      return { size, height }
    },
  }
}

function fill() {
  const room = layout.height - 2 * layout.padding
  const pages = kinds.flatMap((kind, i) => {
    const section = sections.value!.children[i]!.firstElementChild as HTMLElement
    return fillPages(kind, entries[`${kind}s`], measure(section), room)
  })
  emit('filled', readOnly ? pages.map((page) => ({ ...page, readOnly })) : pages)
}

onMounted(() => {
  fill()
  // Rare letters come in a file of their own, which is only loaded when they are needed.
  document.fonts?.addEventListener('loadingdone', fill)
})
onUnmounted(() => document.fonts?.removeEventListener('loadingdone', fill))
watch(() => [entries, layout], fill, { flush: 'post' })
</script>

<template>
  <div ref="sections" class="filler" aria-hidden="true" inert>
    <div v-for="kind in kinds" :key="kind">
      <BookSection
        :page="{ kind, entries: entries[`${kind}s`].map((entry) => ({ entry, size: 1 })), starts: true, ends: true, readOnly }"
      />
    </div>
  </div>
</template>

<style scoped>
.filler {
  position: absolute;
  top: 0;
  left: 0;
  overflow: hidden;
  width: calc(var(--width) - 2 * var(--padding));
  height: 0;
  pointer-events: none;
  visibility: hidden;
}
</style>
