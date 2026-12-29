<script setup lang="ts">
// The look of a book that its owner is reading: purple and polished like foil, with a light that runs over it every few
// seconds. It lies on one side of the book, as large as the element around it and with the same round corners, so that
// nothing of it is beside the book. That element needs a position and, as `--width`, how wide it is. Where something
// of the book is drawn after this, `--over: 1` puts the running light above it, and `--before` says how much of the
// book the light has crossed before it comes to this side, so that it runs over all of them as over a single one.
const { title } = defineProps<{ title: string }>()

/** In milliseconds. The same as in the style. */
const round = 6500

/**
 * All sides of a book show the same moment, also those that appear later. Other books show another one, as it would
 * look like a flash if the light was on all of them at once.
 */
function keepTime({ target }: AnimationEvent) {
  let sum = 0
  for (const letter of title) sum = (sum * 31 + letter.codePointAt(0)!) % 1009
  for (const animation of (target as Element).getAnimations?.({ subtree: true }) ?? []) {
    animation.startTime = -((sum * 0.618) % 1) * round
  }
}
</script>

<template>
  <span class="tint" aria-hidden="true"><span class="light" @animationstart="keepTime" /></span>
</template>

<style scoped>
.tint {
  --shine: var(--color-reading-shine);
  /* The bright line along the edges. BookSpine has a thicker one. */
  --line: calc(var(--width) * 0.02);
  /* What is reflected while no light runs over it: the edge of something bright, as on glass. */
  --gloss: linear-gradient(
    118deg,
    color-mix(in srgb, var(--shine) 52%, transparent),
    color-mix(in srgb, var(--shine) 20%, transparent) 30%,
    transparent 30.4% 36%,
    color-mix(in srgb, var(--shine) 20%, transparent) 36.4% 41%,
    transparent 41.4%
  );

  position: absolute;
  border-radius: inherit;
  inset: 0;
  pointer-events: none;
}

/* A film of color that changes with the place, as on foil, and light that comes from the edges and gets softer towards
   the middle. It never moves, and phones draw it only once. */
.tint::before {
  position: absolute;
  border-radius: inherit;
  background:
    var(--gloss),
    linear-gradient(
      150deg,
      transparent 20%,
      color-mix(in srgb, var(--color-reading-pink) 26%, transparent) 48%,
      transparent 68%,
      color-mix(in srgb, var(--color-reading-blue) 28%, transparent)
    ),
    var(--color-reading);
  box-shadow:
    inset 0 0 calc(var(--line) * 3) var(--line) color-mix(in srgb, var(--color-accent) 40%, var(--color-text)),
    inset 0 0 calc(var(--width) * 0.34) calc(var(--width) * 0.03) var(--color-reading-deep);
  content: '';
  inset: 0;
}

/* It cuts the light off at the edges of the book. Where it can't be seen, a browser does nothing for it. */
.light {
  position: absolute;
  z-index: var(--over, auto);
  overflow: clip;
  border-radius: inherit;
  content-visibility: auto;
  inset: 0;
}

/* A bright band with a thin one ahead of it. It is always as large as the same share of the height of the book, and so
   is its way, so that it is at the same place on each side. Only this moves, which a browser can do without drawing. */
.light::before {
  --lean: 35deg;

  position: absolute;
  top: calc(var(--before, 0px) * -1 * tan(var(--lean)));
  left: 0;
  width: 100%;
  height: 60%;
  background: linear-gradient(
    transparent,
    color-mix(in srgb, var(--color-reading-pink) 38%, transparent) 26%,
    color-mix(in srgb, var(--shine) 62%, transparent) 41%,
    color-mix(in srgb, var(--shine) 94%, transparent) 46% 48%,
    color-mix(in srgb, var(--shine) 48%, transparent) 53%,
    color-mix(in srgb, var(--color-reading-pink) 26%, transparent) 66%,
    transparent 78% 82%,
    color-mix(in srgb, var(--shine) 58%, transparent) 87% 89%,
    transparent 94%
  );
  content: '';
  /* Without motion, a softer light stays near the top, where it is on few of the letters. */
  opacity: 0.6;
  transform: translateY(-25%) skewY(calc(var(--lean) * -1));
  transform-origin: 0 0;
}

@media (prefers-reduced-motion: no-preference) {
  .light::before {
    opacity: 1;
    /* It starts above the book. */
    transform: translateY(-190%) skewY(calc(var(--lean) * -1));
    animation: run 6.5s linear infinite;
  }
}

/* The rest of the time, there is no light. */
@keyframes run {
  45%,
  to {
    transform: translateY(330%) skewY(calc(var(--lean) * -1));
  }
}
</style>
