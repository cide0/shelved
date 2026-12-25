<script setup lang="ts">
// The style that all pages around the login share: the logo and one centered column below it.
</script>

<template>
  <main>
    <div>
      <h1><img src="/shelved-logo.svg" alt="shelved" width="240" height="53" /></h1>
      <slot />
    </div>
  </main>
</template>

<style scoped>
main {
  display: grid;
  min-height: calc(100dvh - 16px);
  margin: 8px;
  padding: 24px 20px;
  border-radius: 12px;
  background: var(--color-surface);
  place-items: center;
}

div {
  width: 100%;
  max-width: 360px;
}

h1 {
  margin: 0 0 52px;
  line-height: 0;
  text-align: center;
}

@media (max-width: 600px) {
  h1 {
    margin-bottom: 48px;
  }

  img {
    width: 200px;
    height: auto;
  }
}
</style>
