<script setup lang="ts">
// The shelf. The compartments between the boards are open at the back. What stands on it
// comes from outside.
import { shelf } from '../../../shared/shelf.ts'

// Each board and post shows another part of its picture, so that no two look the same.
const lid = '-130px -330px'
const rightPost = '-260px -420px'
const compartments = [
  { board: '-60px -20px', top: '-80px -100px' },
  { board: '-420px -140px', top: '-440px -220px' },
  { board: '-350px -260px', top: '-370px -340px' },
]
</script>

<template>
  <div class="shelf" :style="{ width: `${shelf.width}px` }">
    <div class="board lid" :style="{ backgroundPosition: lid }" />
    <div class="frame">
      <div class="post" />
      <div class="compartments">
        <template v-for="{ board, top } in compartments" :key="board">
          <div class="compartment">
            <div class="side" />
            <div class="side right" />
            <div class="top" :style="{ backgroundPosition: top }" />
          </div>
          <div class="board" :style="{ backgroundPosition: board }" />
        </template>
      </div>
      <div class="post" :style="{ backgroundPosition: rightPost }" />
    </div>
    <div class="floor" />
    <slot />
  </div>
</template>

<style scoped>
.shelf {
  --shine: color-mix(in srgb, var(--color-oak-light), var(--color-text));
  --shade: hsl(from var(--color-oak-dark) h 85% 13%);
  --deep-shade: hsl(from var(--color-oak-dark) h 85% 6%);

  position: relative;
  padding: 0 8px 28px;
}

.board,
.top {
  background: var(--color-oak) url('../assets/oak.jpg');
}

.post,
.side {
  background: var(--color-oak) url('../assets/oak-upright.jpg');
}

.board {
  position: relative;
  height: 22px;
  border-radius: 2px;
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--shine) 65%, transparent),
    inset 0 -5px 6px -3px color-mix(in srgb, var(--shade) 55%, transparent),
    0 10px 14px -4px color-mix(in srgb, var(--color-shadow) 60%, transparent);
}

.lid {
  z-index: 1;
  height: 26px;
  margin: 0 -8px;
}

.frame {
  display: flex;
}

.post {
  width: 24px;
  margin-bottom: -16px;
  border-radius: 0 0 3px 3px;
  box-shadow:
    inset 1px 0 0 color-mix(in srgb, var(--shine) 50%, transparent),
    inset -4px 0 5px -2px color-mix(in srgb, var(--shade) 45%, transparent);
}

.compartments {
  flex: 1;
}

.compartment {
  position: relative;
  height: 172px;
}

/* The inner sides of the posts and the top of the board, seen from the front and in the shade. */
.side {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 14px;
}

.right {
  right: 0;
  left: auto;
}

.top {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 18px;
  clip-path: polygon(0 100%, 14px 0, calc(100% - 14px) 0, 100% 100%);
}

.side::after,
.top::after {
  position: absolute;
  background: color-mix(in srgb, var(--deep-shade) 52%, transparent);
  content: '';
  inset: 0;
}

.top::after {
  background: linear-gradient(
    color-mix(in srgb, var(--deep-shade) 62%, transparent),
    color-mix(in srgb, var(--deep-shade) 12%, transparent)
  );
}

/* The shadow on the floor. */
.floor {
  height: 22px;
  margin: 6px -8px 0;
  background: radial-gradient(
    closest-side,
    color-mix(in srgb, var(--color-shadow) 65%, transparent),
    transparent
  );
}
</style>
