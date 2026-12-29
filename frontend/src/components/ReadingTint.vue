<script setup lang="ts">
// The look of a book that its owner is reading: a purple holo foil, as on a collector's card. Bands of color flow into
// each other, soft lights cross them the other way, and in between, the foil is broken into shards like ice. It moves
// as if somebody tilted the book a little, and turns with the 3D book, see tilt.ts. It lies on one side of the book, as
// large as the element around it and with the same round corners. That element needs a position. `--before` says how
// much of the book is to the left of this side, so that the bands run over all sides as over a single one. If only a
// part of the side can be seen, `--from` and `--part` say where it starts and how wide it is, which is less to draw.
import { computed, inject } from 'vue'
import { tiltKey } from '../opening/tilt.ts'

const { title } = defineProps<{ title: string }>()

const tilt = inject(tiltKey, undefined)
/** The part of a band by which it is moved. After a whole one, everything looks the same again. */
const moved = (bands: number) => ((bands % 1) + 1) % 1
const places = computed(() =>
  tilt && {
    bands: { translate: `0 calc(${moved(tilt.value)} * var(--period))` },
    lights: { translate: `0 calc(${moved(-1.3 * tilt.value)} * var(--period))` },
  },
)

/** All sides of a book show the same moment, also those that appear later. Other books show another one. */
function keepTime({ target }: AnimationEvent) {
  let sum = 0
  for (const letter of title) sum = (sum * 31 + letter.codePointAt(0)!) % 1009
  for (const animation of (target as Element).getAnimations?.() ?? []) animation.startTime = sum * -100
}
</script>

<template>
  <span class="tint" aria-hidden="true">
    <span class="foil" :class="{ flat: !tilt }" @animationstart="keepTime">
      <span class="bands" :style="places?.bands" />
      <span class="lights" :style="places?.lights" />
      <span class="shards" />
    </span>
  </span>
</template>

<style scoped>
/* All lengths are shares of the height of the book, which is the same for its spine and its cover. With
   `--coarse`, everything on it is larger, for small pictures. */
.tint {
  --violet: var(--color-holo-violet);
  --deep: var(--color-holo-deep);
  --magenta: var(--color-holo-magenta);
  --pink: var(--color-holo-pink);
  --peach: var(--color-holo-peach);
  --lilac: var(--color-holo-lilac);
  --blue: var(--color-holo-blue);
  --cyan: var(--color-holo-cyan);
  --mint: var(--color-holo-mint);
  --shine: var(--color-holo-shine);
  --shard: calc(8cqh * var(--coarse, 1));

  position: absolute;
  border-radius: inherit;
  container-type: size;
  inset: 0;
  pointer-events: none;
}

/* The film of color with the first shards, and a thin edge that catches the light. It never changes. */
.tint::before {
  position: absolute;
  border-radius: inherit;
  background:
    repeating-linear-gradient(
      17deg,
      color-mix(in srgb, var(--shine) 13%, transparent) 0 calc(var(--shard) * 0.9),
      transparent 0 calc(var(--shard) * 1.7),
      color-mix(in srgb, var(--deep) 18%, transparent) 0 calc(var(--shard) * 2.6),
      transparent 0 calc(var(--shard) * 3.7)
    ),
    repeating-linear-gradient(
      131deg,
      color-mix(in srgb, var(--blue) 20%, transparent) 0 calc(var(--shard) * 1.2),
      transparent 0 calc(var(--shard) * 2.3),
      color-mix(in srgb, var(--shine) 15%, transparent) 0 calc(var(--shard) * 2.9),
      color-mix(in srgb, var(--deep) 17%, transparent) 0 calc(var(--shard) * 4.3)
    ),
    var(--color-holo-film);
  box-shadow:
    inset 0 0 0 max(0.5px, 0.2cqh) color-mix(in srgb, var(--lilac) 60%, transparent),
    inset 0 0 3cqh color-mix(in srgb, var(--lilac) 40%, transparent);
  content: '';
  inset: 0;
}

/* It cuts everything off at the edges of the book. */
.foil {
  position: absolute;
  overflow: clip;
  border-radius: inherit;
  inset: 0;
}

/* A browser does nothing for it where it can't be seen. On the 3D book, they are wrong about what can be seen. */
.flat {
  content-visibility: auto;
}

/* Both are larger than the book, so that they are drawn once and then only moved. */
.bands,
.lights {
  /* How far it moves by itself. After each `--period`, the colors start again. */
  --sway: calc(var(--period) * 0.7);
  /* How much higher or lower a band is at the other edge. */
  --rise: calc(100cqw * tan(var(--lean)));
  --shifted: calc(var(--before, 0px) * tan(var(--lean)));

  position: absolute;
  /* A little wider, so that their edges are never seen. */
  left: calc(var(--from, 0px) - 2px);
  width: calc(var(--part, 100%) + 4px);
  height: calc(100cqh + var(--rise) + var(--sway) + var(--period) * 2);
  transform-origin: calc(2px - var(--from, 0px)) 0;
}

.bands {
  --period: calc(44cqh * var(--coarse, 1));
  --lean: 32deg;

  top: calc(var(--period) * -1 - mod(var(--shifted), var(--period)));
  background: repeating-linear-gradient(
    color-mix(in srgb, var(--violet) 36%, transparent),
    color-mix(in srgb, var(--deep) 40%, transparent) calc(var(--period) * 0.14),
    color-mix(in srgb, var(--magenta) 36%, transparent) calc(var(--period) * 0.28),
    color-mix(in srgb, var(--pink) 38%, transparent) calc(var(--period) * 0.38),
    color-mix(in srgb, var(--peach) 32%, transparent) calc(var(--period) * 0.43),
    color-mix(in srgb, var(--lilac) 24%, transparent) calc(var(--period) * 0.49),
    color-mix(in srgb, var(--violet) 40%, transparent) calc(var(--period) * 0.61),
    color-mix(in srgb, var(--blue) 40%, transparent) calc(var(--period) * 0.74),
    color-mix(in srgb, var(--cyan) 32%, transparent) calc(var(--period) * 0.82),
    color-mix(in srgb, var(--lilac) 22%, transparent) calc(var(--period) * 0.88),
    color-mix(in srgb, var(--violet) 36%, transparent) var(--period)
  );
  transform: skewY(calc(var(--lean) * -1));
}

/* They cross the bands and move against them, which makes the foil look deep. */
.lights {
  --period: calc(38cqh * var(--coarse, 1));
  --lean: 40deg;

  top: calc(var(--rise) * -1 - var(--sway) - var(--period) * 2 + mod(var(--shifted), var(--period)));
  background: repeating-linear-gradient(
    transparent 0 calc(var(--period) * 0.1),
    color-mix(in srgb, var(--shine) 30%, transparent) calc(var(--period) * 0.24),
    color-mix(in srgb, var(--pink) 16%, transparent) calc(var(--period) * 0.33),
    transparent calc(var(--period) * 0.46) calc(var(--period) * 0.62),
    color-mix(in srgb, var(--mint) 20%, transparent) calc(var(--period) * 0.76),
    transparent calc(var(--period) * 0.92) var(--period)
  );
  transform: skewY(var(--lean));
}

/* More shards, which light up and go dark again. */
.shards {
  position: absolute;
  background:
    repeating-linear-gradient(
      74deg,
      transparent 0 calc(var(--shard) * 1.1),
      color-mix(in srgb, var(--pink) 26%, transparent) 0 calc(var(--shard) * 1.9),
      transparent 0 calc(var(--shard) * 3.1),
      color-mix(in srgb, var(--shine) 22%, transparent) 0 calc(var(--shard) * 3.9)
    ),
    repeating-linear-gradient(
      161deg,
      transparent 0 calc(var(--shard) * 2.1),
      color-mix(in srgb, var(--shine) 18%, transparent) 0 calc(var(--shard) * 3.3),
      transparent 0 calc(var(--shard) * 5.3)
    );
  inset: 0;
  opacity: 0.7;
}

/* Only what a browser can move without drawing it again. */
@media (prefers-reduced-motion: no-preference) {
  .bands {
    animation: up 9s ease-in-out infinite alternate;
  }

  .lights {
    animation: down 13s ease-in-out infinite alternate;
  }

  .shards {
    animation: glint 5s ease-in-out infinite alternate;
  }
}

@keyframes up {
  to {
    transform: translateY(calc(var(--sway) * -1)) skewY(calc(var(--lean) * -1));
  }
}

@keyframes down {
  to {
    transform: translateY(var(--sway)) skewY(var(--lean));
  }
}

@keyframes glint {
  from {
    opacity: 0.15;
  }

  to {
    opacity: 1;
  }
}
</style>
