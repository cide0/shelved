<script setup lang="ts">
// Shows the colors and shared elements until the start page gets its real content.
// To remove it, delete this file and its two lines in App.vue.
import { onMounted, ref } from 'vue'
import AppButton from './components/AppButton.vue'
import AppOverlay from './components/AppOverlay.vue'
import IconButton from './components/IconButton.vue'
import InputField from './components/InputField.vue'

const colors = [
  { name: 'Background', variable: '--color-background' },
  { name: 'Panels', variable: '--color-surface' },
  { name: 'Buttons, inputs', variable: '--color-surface-raised' },
  { name: 'Hover, active', variable: '--color-surface-hover' },
  { name: 'Input borders', variable: '--color-border' },
  { name: 'Text', variable: '--color-text' },
  { name: 'Quiet text', variable: '--color-text-muted' },
  { name: 'Accent', variable: '--color-accent' },
  { name: 'Text on accent', variable: '--color-on-accent' },
  { name: 'Errors, deleting', variable: '--color-danger' },
  { name: 'New notifications', variable: '--color-badge' },
  { name: 'Oak, light', variable: '--color-oak-light' },
  { name: 'Oak', variable: '--color-oak' },
  { name: 'Oak, dark', variable: '--color-oak-dark' },
  { name: 'Paper', variable: '--color-paper' },
  { name: 'Paper edges', variable: '--color-paper-edge' },
  { name: 'Lines on paper', variable: '--color-paper-line' },
  { name: 'Text on paper', variable: '--color-ink' },
  { name: 'Quiet text on paper', variable: '--color-ink-muted' },
  { name: 'Accent on paper', variable: '--color-ink-accent' },
]

const values = ref<Record<string, string>>({})
onMounted(() => {
  const style = getComputedStyle(document.documentElement)
  for (const { variable } of colors) {
    // The production build shortens values like #FFFFFF to #FFF.
    const value = style.getPropertyValue(variable).trim().toUpperCase()
    values.value[variable] = value.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3')
  }
})

const username = ref('elias')
const password = ref('elias-books')
const newPassword = ref('')
const takenUsername = ref('mira')
const title = ref('Select this text and let go beside the overlay')
const open = ref(false)
</script>

<template>
  <div class="showcase">
    <section>
      <h2>Colors</h2>
      <dl>
        <div v-for="color in colors" :key="color.variable" class="color">
          <dt>{{ color.name }}</dt>
          <dd>{{ values[color.variable] }}</dd>
          <dd class="variable">{{ color.variable }}</dd>
          <dd class="swatch" :style="{ background: `var(${color.variable})` }" />
        </div>
      </dl>
    </section>

    <section class="elements">
      <h2>Elements</h2>
      <InputField v-model="username" label="Username" autocomplete="off" />
      <InputField v-model="password" label="Password" type="password" autocomplete="off" />
      <div class="buttons">
        <AppButton>Log in</AppButton>
        <AppButton variant="outlined">Sign up</AppButton>
      </div>
      <div class="buttons">
        <IconButton label="Profile" class="profile">E</IconButton>
        <IconButton label="Add" variant="accent">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="M12 4v16M4 12h16" fill="none" stroke="currentColor" stroke-width="2" />
          </svg>
        </IconButton>
      </div>
      <div class="buttons">
        <AppButton variant="danger">Delete account</AppButton>
      </div>
      <InputField
        v-model="newPassword"
        label="New password"
        type="password"
        hint="At least 8 characters"
        autocomplete="off"
      />
      <InputField
        v-model="takenUsername"
        label="New username"
        error="This username is already taken."
        autocomplete="off"
      />
      <div class="buttons">
        <AppButton disabled>Disabled</AppButton>
        <AppButton variant="outlined" @click="open = true">Open overlay</AppButton>
      </div>
    </section>

    <AppOverlay v-if="open" title="Sample overlay" @close="open = false">
      <div class="sample">
        <p>It closes with the X, the Esc key or a click beside it.</p>
        <InputField v-model="title" label="Text" autocomplete="off" />
        <div class="buttons">
          <AppButton @click="open = false">Done</AppButton>
        </div>
      </div>
    </AppOverlay>
  </div>
</template>

<style scoped>
.showcase {
  display: grid;
  gap: 40px;
}

section {
  padding: 32px;
  border-radius: 12px;
  background: var(--color-surface);
}

h2 {
  margin: 0 0 27px;
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.25;
}

dl {
  display: grid;
  margin: 0;
  gap: 22px 20px;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
}

.color {
  display: grid;
  align-content: center;
  column-gap: 14px;
  grid-template-columns: 56px 1fr;
  line-height: 1.3;
}

dt,
dd {
  margin: 0;
  grid-column: 2;
}

dt {
  font-weight: 600;
}

dd {
  color: var(--color-text-muted);
  font-size: 0.875rem;
}

.variable {
  font-size: 0.8125rem;
}

.swatch {
  height: 56px;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  grid-area: 1 / 1 / span 3;
}

.elements,
.sample {
  display: grid;
  align-content: start;
  gap: 22px;
}

.elements h2 {
  margin: 0;
}

.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

/* The first letter of the username stands in for a profile picture. */
.profile {
  background: var(--color-surface-hover);
  font-size: 1.25rem;
  font-weight: 700;
}

.sample p {
  margin: 0;
  color: var(--color-text-muted);
}

@media (min-width: 1100px) {
  .showcase {
    grid-template-columns: 1fr 440px;
  }
}

@media (max-width: 600px) {
  .showcase {
    gap: 16px;
  }

  section {
    padding: 24px;
  }

  /* The elements come first, as the list of colors is long here. */
  .elements {
    order: -1;
  }

  dl {
    gap: 14px;
  }
}
</style>
