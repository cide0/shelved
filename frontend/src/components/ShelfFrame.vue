<script setup lang="ts">
// The shelf without its books: the first part, and at its right end the sections that the user has bought. The
// compartments between the boards are open at the back. What stands on it comes from outside.
import { shelf, shelfWidth, type ShelfLook } from '../../../shared/shelf.ts'

defineProps<ShelfLook & {
  /** The last section was just bought. */
  isExtended?: boolean
  /** There is a dog bed in front of it, which needs some of the floor. */
  hasDog?: boolean
}>()

const lid = '0 0, 0 0, -130px -330px'
const compartments = [
  { board: [60, 20], top: [80, 100] },
  { board: [420, 140], top: [440, 220] },
  { board: [350, 260], top: [370, 340] },
] as const

/**
 * Each board and post shows another part of its picture, so that no two look the same. The shade and the stain, which
 * are laid over the picture, stay where they are.
 */
const cut = ([x, y]: readonly [number, number], part: number) => ({
  backgroundPosition: `0 0, 0 0, ${-x - (part && 1050 + 263 * part)}px ${-y}px`,
})
/** Between the posts, which are 24 wide. The upper board sticks out by 8 on both sides. */
const partWidth = (part: number) => `${part ? shelf.sectionWidth - 24 : shelf.width - 2 * (8 + 24)}px`
</script>

<template>
  <div class="shelf" :class="[type, { floored: hasDog }]" :style="{ width: `${shelfWidth(sections)}px`, '--plastic': color }">
    <div class="board lid" :style="{ backgroundPosition: lid }" />
    <div class="frame">
      <div class="post" />
      <template v-for="(_, part) in sections + 1" :key="part">
        <div
          class="compartments"
          :class="{ arriving: isExtended && part === sections }"
          :style="{ width: partWidth(part) }"
        >
          <template v-for="{ board, top } in compartments" :key="board[0]">
            <div class="compartment">
              <div class="side" />
              <div class="side right" />
              <div class="top" :style="cut(top, part)" />
            </div>
            <div class="board" :style="cut(board, part)" />
          </template>
        </div>
        <div class="post" :class="{ arriving: isExtended && part === sections }" :style="cut([260, 420], part)" />
      </template>
    </div>
    <div class="floor" />
    <slot />
  </div>
</template>

<style scoped>
.shelf {
  /* Laid over the pictures of the oak. */
  --stain: transparent;
  --behind: var(--color-oak);
  --shine: color-mix(in srgb, var(--color-oak-light), var(--color-text));
  --shade: hsl(from var(--color-oak-dark) h 85% 13%);
  --deep-shade: hsl(from var(--color-oak-dark) h 85% 6%);

  position: relative;
  padding: 0 8px 28px;
}

.floored {
  padding-bottom: 116px;
}

/* A stain and not a filter, which would be slow while the user zooms. */
.dark {
  --stain: var(--color-dark-stain);
  /* The light oak would shine through at the edges. */
  --behind: transparent;
  --shine: var(--color-dark-oak-light);
}

.board,
.top {
  --picture: url('../assets/oak.jpg');
}

.post,
.side {
  --picture: url('../assets/oak-upright.jpg');
}

.board,
.post,
.side,
.top {
  background-color: var(--behind);
  background-image: var(--in-shade, none), linear-gradient(var(--stain), var(--stain)), var(--picture);
}

.plastic :is(.board, .post, .side, .top) {
  background: var(--in-shade, none), var(--plastic);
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

.plastic .board {
  --light: var(--color-text);
  --dark: var(--color-shadow);

  border-radius: 6px;
  box-shadow:
    inset 0 3px 3px -1px color-mix(in srgb, var(--light) 75%, transparent),
    inset 0 9px 6px -5px color-mix(in srgb, var(--light) 30%, transparent),
    inset 0 -7px 7px -3px color-mix(in srgb, var(--dark) 28%, transparent),
    0 10px 14px -4px color-mix(in srgb, var(--dark) 60%, transparent);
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
  flex: none;
  margin-bottom: -16px;
  border-radius: 0 0 3px 3px;
  box-shadow:
    inset 1px 0 0 color-mix(in srgb, var(--shine) 50%, transparent),
    inset -4px 0 5px -2px color-mix(in srgb, var(--shade) 45%, transparent);
}

.plastic .post {
  --light: var(--color-text);
  --dark: var(--color-shadow);

  border-radius: 0 0 6px 6px;
  box-shadow:
    inset 4px 0 3px -2px color-mix(in srgb, var(--light) 65%, transparent),
    inset 9px 0 7px -5px color-mix(in srgb, var(--light) 28%, transparent),
    inset -6px 0 6px -2px color-mix(in srgb, var(--dark) 28%, transparent);
}

.compartments {
  flex: none;
}

.compartment {
  position: relative;
  height: 172px;
}

/* The inner sides of the posts and the top of the board, seen from the front and in the shade. */
.side {
  --dim: color-mix(in srgb, var(--deep-shade) 52%, transparent);
  --in-shade: linear-gradient(var(--dim), var(--dim));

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
  --in-shade: linear-gradient(
    color-mix(in srgb, var(--deep-shade) 62%, transparent),
    color-mix(in srgb, var(--deep-shade) 12%, transparent)
  );

  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  height: 18px;
  clip-path: polygon(0 100%, 14px 0, calc(100% - 14px) 0, 100% 100%);
}

/* Plastic lets some light through. */
.plastic .side {
  --dim: color-mix(in srgb, var(--color-shadow) 32%, transparent);
}

.plastic .top {
  --in-shade: linear-gradient(
    color-mix(in srgb, var(--color-shadow) 38%, transparent),
    color-mix(in srgb, var(--color-shadow) 7%, transparent)
  );
}

@media (prefers-reduced-motion: no-preference) {
  .arriving {
    animation: arrive 0.7s cubic-bezier(0.2, 0.8, 0.3, 1);
  }
}

@keyframes arrive {
  from {
    opacity: 0;
    translate: 90px;
  }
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
