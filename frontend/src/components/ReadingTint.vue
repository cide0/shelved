<script setup lang="ts">
// The look of a book that its owner is reading: a smooth purple holo foil, as on a collector's card. Wide bands of color
// flow into each other, and a soft light crosses them the other way. It moves as if somebody tilted the book a little,
// and turns with the 3D book, see tilt.ts. It lies on one side of the book, as large as the element around it and with
// the same round corners. That element needs a position. `--before` says how much of the book is to the left of this
// side, so that the bands run over all sides as over a single one. If only a part of the side can be seen, `--from` and
// `--part` say where it starts and how wide it is, which is less to draw.
import { computed, inject, useTemplateRef, watch } from 'vue'
import { driftKey, tiltKey } from '../opening/tilt.ts'

const { title, still } = defineProps<{
  title: string
  /** It does not move on the shelf, as browsers draw letters that are above something moving less sharply. */
  still?: boolean
}>()

const tilt = inject(tiltKey, undefined)
/** The part of a band by which it is moved. After a whole one, everything looks the same again. */
const moved = (bands: number) => ((bands % 1) + 1) % 1
const places = computed(() =>
  tilt && {
    bands: { translate: `0 calc(${moved(tilt.value)} * var(--period))` },
    light: { translate: `0 calc(${moved(-1.3 * tilt.value)} * var(--period))` },
  },
)

const drift = inject(driftKey, undefined)
/** All sides of a book show the same moment, also those that appear later. In a list, each book shows another one. */
function keepTime({ target }: AnimationEvent) {
  let sum = 0
  for (const letter of title) sum = (sum * 31 + letter.codePointAt(0)!) % 1009
  const start = drift ? drift.start : sum * -100
  for (const animation of (target as Element).getAnimations?.() ?? []) animation.startTime = start
}

// Sides that can't be seen yet are still at once, and the others get there from where they are.
const isStill = computed(() => (drift ? drift.isGoingBack.value : still))
const bands = useTemplateRef('bands')
const light = useTemplateRef('light')
watch(
  isStill,
  () => {
    for (const layer of [bands.value, light.value]) {
      if (!layer?.getAnimations?.().length) continue
      const { transform } = getComputedStyle(layer)
      layer.animate([{ transform, offset: 0 }], { duration: 600, easing: 'ease-in-out' })
    }
  },
)
</script>

<template>
  <span class="tint" aria-hidden="true">
    <span class="foil" :class="{ flat: !tilt, still: isStill }" @animationstart="keepTime">
      <span ref="bands" class="bands" :style="places?.bands" />
      <span ref="light" class="light" :style="places?.light" />
    </span>
  </span>
</template>

<style scoped>
/* All lengths are shares of the height of the book, which is the same for its spine and its cover. */
.tint {
  --violet: var(--color-holo-violet);
  --pink: var(--color-holo-pink);
  --lilac: var(--color-holo-lilac);
  --blue: var(--color-holo-blue);
  --ice: var(--color-holo-ice);
  --shine: var(--color-holo-shine);

  position: absolute;
  border-radius: inherit;
  container-type: size;
  inset: 0;
  pointer-events: none;
}

/* The film of color, and a thin edge that catches the light. It never changes. */
.tint::before {
  position: absolute;
  border-radius: inherit;
  background: var(--color-holo-film);
  box-shadow:
    inset 0 0 0 max(0.5px, 0.2cqh) color-mix(in srgb, var(--lilac) 50%, transparent),
    inset 0 0 3cqh color-mix(in srgb, var(--lilac) 25%, transparent);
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
.light {
  /* How far it moves by itself. After each `--period`, the colors start again. */
  --sway: calc(var(--period) * 0.5);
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
  --period: 76cqh;
  --lean: 32deg;

  top: calc(var(--period) * -1 - mod(var(--shifted), var(--period)));
  background: repeating-linear-gradient(
    color-mix(in srgb, var(--violet) 44%, transparent),
    color-mix(in srgb, var(--pink) 40%, transparent) calc(var(--period) * 0.28),
    color-mix(in srgb, var(--lilac) 28%, transparent) calc(var(--period) * 0.46),
    color-mix(in srgb, var(--blue) 40%, transparent) calc(var(--period) * 0.7),
    color-mix(in srgb, var(--violet) 44%, transparent) var(--period)
  );
  transform: skewY(calc(var(--lean) * -1));
}

/* It crosses the bands and moves against them, which makes the foil look deep. As on real foil, its edges have colors. */
.light {
  --period: 90cqh;
  --lean: 40deg;

  top: calc(var(--rise) * -1 - var(--sway) - var(--period) * 2 + mod(var(--shifted), var(--period)));
  background: repeating-linear-gradient(
    transparent 0 calc(var(--period) * 0.24),
    color-mix(in srgb, var(--pink) 20%, transparent) calc(var(--period) * 0.38),
    color-mix(in srgb, var(--shine) 30%, transparent) calc(var(--period) * 0.5),
    color-mix(in srgb, var(--ice) 20%, transparent) calc(var(--period) * 0.62),
    transparent calc(var(--period) * 0.76) var(--period)
  );
  transform: skewY(var(--lean));
}

/* Only what a browser can move without drawing it again. */
@media (prefers-reduced-motion: no-preference) {
  .foil:not(.still) .bands {
    animation: up 12s ease-in-out infinite alternate;
  }

  .foil:not(.still) .light {
    animation: down 16s ease-in-out infinite alternate;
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
</style>
