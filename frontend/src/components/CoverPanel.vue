<script setup lang="ts">
// Next to the cover that is being made: the colors, the font and the shapes to choose from, or everything about the shape
// or the title that is picked.
import { computed, ref, watch } from 'vue'
import { fittingColors, hasSecondColor, limits, maxShapes, shapeById, shapes } from '../../../shared/designs.ts'
import { partNames, type Designing } from '../designs/designing.ts'
import { reachOf } from '../designs/reach.ts'
import AppButton from './AppButton.vue'
import ColorChoice from './ColorChoice.vue'
import FontChoice from './FontChoice.vue'
import SliderField from './SliderField.vue'

const { designing } = defineProps<{ designing: Designing }>()
const emit = defineEmits<{
  /** The button that was clicked is gone or gray, so the focus goes to the cover. */
  picked: []
}>()

const base = computed(() => designing.design[designing.part].base)
const shape = computed(() => designing.item && shapeById(designing.item.id))
const hasSecond = computed(() => Boolean(shape.value && hasSecondColor(shape.value)))

/** Each one as large as it fits on its button. Only the middle of a long stripe is shown. */
const choices = computed(() => {
  const { a, b } = fittingColors(base.value)
  return shapes.map(({ id, name, draw }) => {
    const { x, y, width, height } = reachOf(id)
    const size = width > 100 ? 44 : Math.max(width, height)
    return {
      id,
      name,
      viewBox: `${x + width / 2 - size / 2} ${y + height / 2 - size / 2} ${size} ${size}`,
      svg: draw(a, b, base.value),
    }
  })
})

/** The color that is being mixed. All of it is one step back. */
const mixing = ref<'base' | 'a' | 'b'>()
function mix(color: typeof mixing.value, isOpen = false) {
  designing.end()
  mixing.value = isOpen ? color : undefined
}
watch([() => designing.part, () => designing.picked], () => mix(undefined))
function paint(use: () => void) {
  if (!mixing.value) return designing.change(use)
  designing.begin(`color ${mixing.value}`)
  use()
}

function add(id: string) {
  designing.add(id)
  emit('picked')
}
function bringToFront() {
  designing.bringToFront()
  emit('picked')
}
function done() {
  designing.picked = undefined
  emit('picked')
}
function remove() {
  designing.remove()
  emit('picked')
}
</script>

<template>
  <div v-if="designing.picked === 'label'" key="label" class="group">
    <div class="row">
      <h2>Title</h2>
      <AppButton class="small" variant="raised" @click="done">Done</AppButton>
    </div>
    <SliderField
      label="Size"
      :min="limits.labelSize[0]"
      :max="limits.labelSize[1]"
      :step="0.01"
      :model-value="designing.label.s"
      @update:model-value="designing.resizeLabel($event)"
      @begin="designing.begin('size')"
      @end="designing.end"
    />
    <FontChoice
      open
      :model-value="designing.design.font"
      @update:model-value="designing.change(() => (designing.design.font = $event))"
    />
  </div>
  <div v-else-if="designing.item && shape" :key="`${designing.part} ${designing.picked}`" class="group">
    <div class="row">
      <h2>{{ shape.name }}</h2>
      <AppButton class="small" variant="raised" @click="done">Done</AppButton>
    </div>
    <SliderField
      label="Size"
      :min="limits.size[0]"
      :max="limits.size[1]"
      :step="0.05"
      :model-value="designing.item.s"
      @update:model-value="designing.resizeShape($event)"
      @begin="designing.begin('size')"
      @end="designing.end"
    />
    <SliderField
      label="Turn"
      :min="-179"
      :max="180"
      :step="1"
      :model-value="designing.item.r"
      @update:model-value="designing.turnShape($event)"
      @begin="designing.begin('turn')"
      @end="designing.end"
    />
    <ColorChoice
      :title="hasSecond ? 'First color' : 'Color'"
      :model-value="designing.item.a"
      :mixing="mixing === 'a'"
      @update:model-value="paint(() => (designing.item!.a = $event))"
      @update:mixing="mix('a', $event)"
    />
    <ColorChoice
      v-if="hasSecond"
      title="Second color"
      :model-value="designing.item.b"
      :mixing="mixing === 'b'"
      @update:model-value="paint(() => (designing.item!.b = $event))"
      @update:mixing="mix('b', $event)"
    />
    <div class="acts">
      <AppButton
        class="small"
        variant="raised"
        :disabled="designing.picked === designing.items.length - 1"
        @click="bringToFront"
      >
        To the front
      </AppButton>
      <AppButton class="small" variant="raised" @click="remove">Remove</AppButton>
    </div>
  </div>
  <div v-else :key="designing.part" class="group">
    <ColorChoice
      title="Base color"
      :model-value="base"
      :mixing="mixing === 'base'"
      @update:model-value="paint(() => (designing.design[designing.part].base = $event))"
      @update:mixing="mix('base', $event)"
    />
    <FontChoice
      :model-value="designing.design.font"
      @update:model-value="designing.change(() => (designing.design.font = $event))"
    />
    <div class="row">
      <h2>Shapes</h2>
      <small role="status">{{ designing.items.length }} of {{ maxShapes }} on the {{ partNames[designing.part].toLowerCase() }}</small>
    </div>
    <div class="shapes" :style="{ '--base': base }">
      <button
        v-for="{ id, name, viewBox, svg } in choices"
        :key="id"
        type="button"
        :aria-label="`Add ${name.toLowerCase()}`"
        :title="name"
        :disabled="designing.isFull"
        @click="add(id)"
      >
        <svg :viewBox="viewBox" aria-hidden="true" v-html="svg" />
      </button>
    </div>
  </div>
</template>

<style scoped>
.group {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

h2 {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

/* A bit more space above each heading but the first one. */
.group > :deep(h2:not(:first-child)),
.group > :deep(.row:not(:first-child)) {
  margin-top: 10px;
}

small {
  color: var(--color-text-muted);
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}

.small {
  min-height: 44px;
  padding-inline: 18px;
}

.acts {
  display: flex;
  flex-wrap: wrap;
  margin-top: 4px;
  gap: 8px;
}

.acts button {
  flex: 1;
  white-space: nowrap;
}

.shapes {
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(5, minmax(0, 1fr));
}

.shapes button {
  padding: 15%;
  border: 0;
  border-radius: 12px;
  aspect-ratio: 1;
  background: var(--base);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-text) 12%, transparent);
  cursor: pointer;
}

.shapes button:disabled {
  cursor: default;
  opacity: 0.4;
}

.shapes svg {
  display: block;
  width: 100%;
  height: 100%;
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .shapes button {
    transition: scale 0.15s;
  }

  .shapes button:enabled:hover {
    scale: 1.07;
  }
}
</style>
