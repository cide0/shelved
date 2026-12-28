<script setup lang="ts">
// The shelf without its books: the first part, at its right end the sections that the user has bought, and on top the
// rows of small shelves. The compartments between the boards are open at the back. What stands on it comes from outside.
// Everybody sees it from the left and from above. So the left sides of all posts are visible, which is the outside of the
// shelf at its left end, and the tops of all boards.
import { computed } from 'vue'
import { shelf, shelfWidth, topBay, topPost, type ShelfLook } from '../../../shared/shelf.ts'
import { lidClip, lidEndMask, lidEndWidth, lidHeight } from '../lid.ts'
import { shelfDepth } from '../shelf.ts'

const { sections, tops, isExtended, newTop } = defineProps<ShelfLook & {
  /** The last section was just bought. */
  isExtended?: boolean
  /** The compartment of the small shelf that was just bought. */
  newTop?: number
  /** There is a dog bed in front of it, which needs some of the floor. */
  hasDog?: boolean
}>()

/** How round the corners of the lid are. */
const lidRadius = (type: ShelfLook['type']) => (type === 'plastic' ? 6 : 2)

interface Compartment {
  /** Which part of its picture the top of the board below shows. */
  top: readonly [number, number]
  /** The same for the board. The small shelves have none, as they stand on a lid. */
  board?: readonly [number, number]
}
const compartments: Compartment[] = [
  { board: [60, 20], top: [80, 100] },
  { board: [420, 140], top: [440, 220] },
  { board: [350, 260], top: [370, 340] },
]
const small: Compartment[] = [{ top: [210, 40] }]

/**
 * Each board and post shows another part of its picture, so that no two look the same. The shade and the stain, which
 * are laid over the picture, stay where they are.
 */
const cut = ([x, y]: readonly [number, number], part: number) => ({
  backgroundPosition: `0 0, 0 0, ${-x - (part && 1050 + 263 * part)}px ${-y}px`,
})
const postWidth = 24
/** The lid sticks out this far on both sides. */
const over = 8

/** The shelf itself, and then each row on top, which stands on the one before. */
const rows = computed(() => [
  {
    up: 0,
    compartments,
    /** Between the posts. */
    widths: Array.from({ length: sections + 1 }, (_, part) => (part ? shelf.sectionWidth - postWidth : shelf.width - 2 * (over + postWidth))),
    lid: shelfWidth(sections),
    seed: 0,
    arriving: isExtended ? sections : undefined,
    isNew: false,
  },
  ...tops.map((length, row) => {
    const column = Array.from({ length }, (_, column) => column).find((column) => topBay(row, column) === newTop)
    return {
      up: shelf.topHeight * (row + 1),
      compartments: small,
      widths: Array.from({ length }, (_, column) => topPost(column + 1) - topPost(column) - postWidth),
      lid: topPost(length) + postWidth / 2 + over,
      seed: 5 * (row + 1),
      arriving: column,
      /** Then its lid arrives too. */
      isNew: column === 0,
    }
  }),
])
</script>

<template>
  <div
    class="shelf"
    :class="[type, { floored: hasDog }]"
    :style="{
      width: `${shelfWidth(sections)}px`,
      '--plastic': color,
      '--left': `${shelfDepth.left}px`,
      '--up': `${shelfDepth.top}px`,
      '--lid': `${lidHeight}px`,
      '--round': `${lidRadius(type)}px`,
    }"
  >
    <template v-for="(row, i) in rows" :key="i">
      <div class="frame" :class="{ small: i, dropping: row.isNew }" :style="i ? { top: `${lidHeight - row.up}px` } : undefined">
        <div class="outside" />
        <div class="post" />
        <template v-for="(width, part) in row.widths" :key="part">
          <div
            class="compartments"
            :class="{ arriving: part === row.arriving && !row.isNew }"
            :style="{ width: `${width}px` }"
          >
            <div class="side" :style="cut([100, 60], part + row.seed)" />
            <template v-for="{ board, top } in row.compartments" :key="top[0]">
              <div class="compartment">
                <div class="top" :style="cut(top, part + row.seed)" />
              </div>
              <div v-if="board" class="board" :style="cut(board, part)" />
            </template>
          </div>
          <div class="post" :class="{ arriving: part === row.arriving && !row.isNew }" :style="cut([260, 420], part + row.seed)" />
        </template>
      </div>
      <!-- What stands on the lid is in front of its top, but behind its front. -->
      <div
        class="lid-back"
        :class="{ dropping: row.isNew }"
        :style="{ top: `${-row.up - shelfDepth.top}px`, width: `${row.lid + shelfDepth.left}px`, clipPath: lidClip(lidRadius(type)) }"
      >
        <div class="lid-top" :style="cut([60, 120], row.seed)" />
        <div class="lid-end" :style="{ width: `${lidEndWidth}px`, maskImage: lidEndMask(lidRadius(type)) }" />
      </div>
      <div class="lid" :class="{ dropping: row.isNew }" :style="{ top: `${-row.up}px`, width: `${row.lid}px` }">
        <div class="board" :style="cut([130, 330], row.seed)" />
      </div>
    </template>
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
  padding: var(--lid) 8px 28px;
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

/*
 * Shades cannot make dark plastic much darker, so its shape shows in what it reflects: a soft gray at the edges, and
 * more light the more a side faces up. This starts below the lightness of all light colors and grows with the darkness.
 */
.plastic {
  /* From 0 to 1. Here, `l` is the lightness of the color that is changed with it. */
  --darkness: clamp(0, 1.6 - 2.5 * l, 1);
  /* Not even black plastic is as black as a hole. */
  --lightness: (l + 0.14 * clamp(0, 1 - 3 * l, 1));
  --shine: oklch(from var(--plastic) 1 0 h / calc(1 - 0.66 * var(--darkness)));
  --front: oklch(from var(--plastic) calc(var(--lightness)) c h);
  --from-above: oklch(from var(--plastic) calc(var(--lightness) + 0.13 * var(--darkness)) c h);
  --from-left: oklch(from var(--plastic) calc(var(--lightness) + 0.07 * var(--darkness)) c h);
}

.board,
.top,
.lid-top {
  --picture: url('../assets/oak.jpg');
}

.post,
.side,
.outside,
.lid-end {
  --picture: url('../assets/oak-upright.jpg');
}

:is(.board, .post, .side, .top, .outside, .lid-top, .lid-end) {
  background-color: var(--behind);
  background-image: var(--in-shade, none), linear-gradient(var(--stain), var(--stain)), var(--picture);
}

.plastic :is(.board, .post, .side, .top, .outside, .lid-top, .lid-end) {
  background: var(--in-shade, none), var(--face, var(--front));
}

.plastic :is(.top, .lid-top) {
  --face: var(--from-above);
}

.plastic :is(.side, .outside, .lid-end) {
  --face: var(--from-left);
}

.board {
  position: relative;
  height: 22px;
  /* The round ends are behind the posts, where they leave no gap. Only those of the lid stick out. */
  margin: 0 -8px;
  border-radius: 2px;
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--shine) 65%, transparent),
    inset 0 -5px 6px -3px color-mix(in srgb, var(--shade) 55%, transparent),
    var(--thrown, 0 10px 14px -4px color-mix(in srgb, var(--color-shadow) 60%, transparent));
}

.plastic .board {
  --light: var(--shine);
  --dark: var(--color-shadow);

  border-radius: 6px;
  box-shadow:
    inset 0 3px 3px -1px color-mix(in srgb, var(--light) 75%, transparent),
    inset 0 9px 6px -5px color-mix(in srgb, var(--light) 30%, transparent),
    inset 0 -7px 7px -3px color-mix(in srgb, var(--dark) 28%, transparent),
    var(--thrown, 0 10px 14px -4px color-mix(in srgb, var(--dark) 60%, transparent));
}

/* The lid throws its shadow from behind, or its front would seem to float in front of its left end. */
.lid {
  position: absolute;
  z-index: 1;
  left: 0;
  height: var(--lid);
  border-radius: var(--round);
  box-shadow: 0 10px 14px -4px color-mix(in srgb, var(--color-shadow) 60%, transparent);
}

.shelf .lid .board {
  --thrown: 0 0 transparent;

  height: 100%;
  margin: 0;
  border-radius: inherit;
}

.frame {
  position: relative;
  display: flex;
  /* The posts are in front of the boards, but not in front of what stands on them. */
  isolation: isolate;
}

/* It stands on the lid below, where the front of its posts ends at the edge. */
.small {
  position: absolute;
  left: 8px;

  &.frame .post {
    margin-bottom: 0;
    border-radius: 0;
  }

  .side,
  .outside {
    bottom: 0;
  }
}

.post {
  z-index: 1;
  width: 24px;
  flex: none;
  margin-bottom: -24px;
  border-radius: 0 0 3px 3px;
  box-shadow:
    inset 1px 0 0 color-mix(in srgb, var(--shine) 50%, transparent),
    inset -4px 0 5px -2px color-mix(in srgb, var(--shade) 45%, transparent);
}

.plastic .post {
  --light: var(--shine);
  --dark: var(--color-shadow);

  border-radius: 0 0 6px 6px;
  box-shadow:
    inset 4px 0 3px -2px color-mix(in srgb, var(--light) 65%, transparent),
    inset 9px 0 7px -5px color-mix(in srgb, var(--light) 28%, transparent),
    inset -6px 0 6px -2px color-mix(in srgb, var(--dark) 28%, transparent);
}

.compartments {
  position: relative;
  flex: none;
}

.compartment {
  position: relative;
  height: 172px;
}

/*
 * The left side of the post at the right end and the top of the board, both in the shade. On its way to the back,
 * everything runs to the left and up.
 */
.side {
  --dim: color-mix(in srgb, var(--deep-shade) 52%, transparent);
  --in-shade: linear-gradient(var(--dim), var(--dim));

  position: absolute;
  top: 0;
  right: 0;
  /* Behind the boards and down to the floor, where it ends a little above the round corner of the post. */
  bottom: -22px;
  width: var(--left);
  clip-path: polygon(0 0, 100% 0, 100% 100%, 0 calc(100% - var(--up)));
}

/* The same side of the first post, which gets more light. It starts behind the end of the lid. */
.outside {
  --dim: color-mix(in srgb, var(--deep-shade) 38%, transparent);
  --in-shade: linear-gradient(var(--dim), var(--dim));

  position: absolute;
  top: calc(-1 * var(--up));
  bottom: -22px;
  left: calc(-1 * var(--left));
  width: var(--left);
  background-position: 0 0, 0 0, -180px -240px;
  clip-path: polygon(0 0, 100% 0, 100% 100%, 0 calc(100% - var(--up)));
}

/* The lid from above and from the left. Its outline is as round as its front. */
.lid-back {
  position: absolute;
  left: calc(-1 * var(--left));
  height: calc(var(--up) + var(--lid));
}

.lid-top,
.lid-end {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
}

.lid-top {
  /* It gets the most light. */
  --in-shade: linear-gradient(
    color-mix(in srgb, var(--shine) 16%, transparent),
    color-mix(in srgb, var(--shine) 42%, transparent) var(--up)
  );

  right: 0;
}

.lid-end {
  --dim: color-mix(in srgb, var(--deep-shade) 38%, transparent);
  --in-shade: linear-gradient(var(--dim), var(--dim));

  background-position: 0 0, 0 0, -330px -90px;
}

.top {
  --in-shade: linear-gradient(
    color-mix(in srgb, var(--deep-shade) 62%, transparent),
    color-mix(in srgb, var(--deep-shade) 12%, transparent)
  );

  position: absolute;
  right: 0;
  /* The last pixel is behind the edge of the board, or a dark line would show between them at some sizes. */
  bottom: -1px;
  left: 0;
  height: 19px;
  clip-path: polygon(0 100%, 0 0, calc(100% - var(--left)) 0, 100% var(--up), 100% 100%);
}

/* Plastic lets some light through. */
.plastic .side {
  --dim: color-mix(in srgb, var(--color-shadow) 32%, transparent);
}

.plastic .frame:not(.small) .side {
  bottom: -20px;
}

.plastic :is(.outside, .lid-end) {
  --dim: color-mix(in srgb, var(--color-shadow) 22%, transparent);
}

.plastic .frame:not(.small) .outside {
  bottom: -20px;
}

.plastic .lid-top {
  --in-shade: linear-gradient(
    color-mix(in srgb, var(--color-shadow) 16%, transparent),
    color-mix(in srgb, var(--color-shadow) 3%, transparent) var(--up)
  );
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

  .small .arriving {
    animation-name: land;
  }

  .dropping {
    animation: land 0.7s cubic-bezier(0.2, 0.8, 0.3, 1);
  }
}

@keyframes arrive {
  from {
    opacity: 0;
    translate: 90px;
  }
}

@keyframes land {
  from {
    opacity: 0;
    translate: 0 -70px;
  }
}

/* The shadow on the floor. */
.floor {
  height: 22px;
  margin: 14px -8px -8px;
  background: radial-gradient(
    closest-side,
    color-mix(in srgb, var(--color-shadow) 65%, transparent),
    transparent
  );
}
</style>
