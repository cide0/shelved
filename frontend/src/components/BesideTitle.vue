<!-- Puts a number beside a title on the middle of the title's letters. Most of them are small ones, so
     this is lower than the middle of the line. It needs the font size and the line height of the title. -->
<template>
  <div class="beside">
    <div class="middle"><slot /></div>
  </div>
</template>

<style scoped>
/* All browsers agree on where the letters stand, so everything is measured from there. */
.beside {
  position: relative;
  /* The middle of the ink of "Your shelf" and "Your books". In half pixels, so that the number does not
     end up a pixel off when the browser rounds. Older browsers use the first line. */
  top: -0.295em;
  top: calc(-1 * round(0.295em, 0.5px));
  display: flex;
  flex: none;
  align-items: baseline;
}

/* An empty line like the one of the title, which is why its letters would stand at the same height. */
.beside::before {
  content: '\200b';
}

/* Has no height, so the title and its row stay as they are. What is inside is around the line that the
   letters stand on. */
.middle {
  display: flex;
  height: 0;
  align-items: center;
  font-size: 1rem;
}

.middle::before {
  align-self: baseline;
  content: '';
}
</style>
