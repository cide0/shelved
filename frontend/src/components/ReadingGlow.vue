<script setup lang="ts">
// The glow around a book that is off the shelf, while its owner is reading it. It is drawn anew for every step of an
// animation, so it is a small picture with half of the pixels in each direction, which nobody sees in something so soft.
import { onMounted, useTemplateRef, watchEffect } from 'vue'
import { widerOutline, type Outline } from '../opening/glow.ts'

const { outlines, reach, strength } = defineProps<{
  /** Of everything that glows, on the screen. */
  outlines: Outline[]
  /** How far it can be seen around the book, in pixels. */
  reach: number
  /** From 0 to 1. */
  strength: number
}>()

const detail = 0.5
/** Close to the book it is bright, and further away softer. In shares of the reach, as on the shelf. */
const layers = [
  { blur: 0.9, wider: 0.1, alpha: 0.6 },
  { blur: 0.35, wider: 0.08, alpha: 0.75 },
]

const canvas = useTemplateRef('canvas')
let color = ''

function draw() {
  const { innerWidth, innerHeight } = window
  const { value: element } = canvas
  const context = element?.getContext('2d')
  // Read before anything else, as it has to be drawn again when one of them changes.
  const [shapes, far, shown] = [outlines, reach, strength]
  if (!element || !context) return
  const [width, height] = [Math.ceil(innerWidth * detail), Math.ceil(innerHeight * detail)]
  if (element.width !== width || element.height !== height) {
    Object.assign(element, { width, height })
    Object.assign(element.style, { width: `${width / detail}px`, height: `${height / detail}px` })
  }
  context.clearRect(0, 0, width, height)
  // Only the shadow is on the picture. What throws it is beside it, as its edges would be too hard.
  context.shadowOffsetX = 2 * width
  context.shadowColor = color
  for (const { blur, wider, alpha } of layers) {
    context.globalAlpha = alpha * shown
    context.shadowBlur = blur * far * detail
    context.beginPath()
    for (const shape of shapes) {
      for (const [i, { x, y }] of widerOutline(shape, wider * far).entries()) {
        context[i ? 'lineTo' : 'moveTo'](x * detail - 2 * width, y * detail)
      }
      context.closePath()
    }
    context.fill()
  }
}

onMounted(() => {
  color = getComputedStyle(canvas.value!).color
  watchEffect(draw, { flush: 'post' })
})
</script>

<template>
  <canvas ref="canvas" class="glow" aria-hidden="true" />
</template>

<style scoped>
.glow {
  position: absolute;
  top: 0;
  left: 0;
  color: var(--color-accent);
  pointer-events: none;
}
</style>
