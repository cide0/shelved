<script setup lang="ts">
// A book on a wishlist.
import type { Wish } from '../../../shared/wishes.ts'
import BookCover from './BookCover.vue'
import GoogleLink from './GoogleLink.vue'
import IconButton from './IconButton.vue'

defineProps<{
  wish: Wish
  /** Friends can only look at it. */
  isOwn: boolean
  /** Why it could not be put on the shelf. */
  error?: string
}>()
const emit = defineEmits<{ edit: []; shelve: [] }>()
</script>

<template>
  <li>
    <div class="picture"><BookCover :title="wish.title" :url="wish.coverUrl" :searching="false" /></div>
    <div class="text">
      <strong>{{ wish.title }}</strong>
      <span class="author">{{ wish.author }}</span>
      <div class="facts">
        <small v-if="wish.pages">{{ wish.pages }} {{ wish.pages === 1 ? 'page' : 'pages' }}</small>
        <GoogleLink v-if="wish.googleId" :id="wish.googleId" :title="wish.title" />
      </div>
    </div>
    <div v-if="isOwn" class="buttons">
      <IconButton :label="`Edit the links of “${wish.title}”`" @click="emit('edit')">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="m4 20 1-4L16.500 4.500l3 3L8 19z" />
        </svg>
      </IconButton>
      <IconButton :label="`Put “${wish.title}” on your shelf`" @click="emit('shelve')">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path d="M5.500 4v13M10 4v13M14.200 4.500 18 17M3 20.500h18" />
        </svg>
      </IconButton>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
    <div class="links">
      <a
        v-for="[shop, link] in [['Amazon', wish.amazon], ['Thalia', wish.thalia]]"
        :key="shop"
        :href="link"
        target="_blank"
        rel="noopener noreferrer"
      >
        {{ shop }}<span class="hidden">: {{ wish.title }}</span>
        <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
          <path
            d="M10 13a5 5 0 0 0 7.500.500l3-3a5 5 0 0 0-7-7l-1.700 1.700M14 11a5 5 0 0 0-7.500-.500l-3 3a5 5 0 0 0 7 7l1.700-1.700"
          />
        </svg>
      </a>
    </div>
  </li>
</template>

<style scoped>
li {
  display: grid;
  column-gap: 14px;
  grid-template:
    'picture text buttons' auto
    'picture text error' 1fr
    'picture links links' auto / 56px minmax(0, 1fr) auto;
}

.picture {
  grid-area: picture;
}

.text {
  display: grid;
  align-content: start;
  grid-area: text;
  line-height: 1.35;
}

li:not(:has(.buttons)) .text {
  grid-column-end: -1;
}

strong,
.author {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  overflow-wrap: anywhere;
}

.author {
  -webkit-line-clamp: 2;
}

.facts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 12px;
}

small {
  color: var(--color-text-muted);
  font-size: 0.875rem;
  white-space: nowrap;
}

/* Easy to hit without needing more room than its text. */
.facts a {
  margin-block: -12.5px;
}

/* Its frame would be behind the links to the shops otherwise. */
.facts a:focus-visible {
  position: relative;
  z-index: 1;
}

.buttons {
  display: flex;
  gap: 8px;
  grid-area: buttons;
}

/* Exactly below the buttons, whose column it does not make wider. */
p {
  width: 0;
  min-width: 100%;
  margin: 6px 0 0;
  color: var(--color-danger);
  font-size: 0.875rem;
  grid-area: error;
  line-height: 1.2;
  text-align: center;
  text-wrap: balance;
}

.links {
  /* Can be hit where the link to Google above it would be in the way. */
  position: relative;
  display: flex;
  column-gap: 24px;
  grid-area: links;
}

.links a {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  border-radius: 4px;
  color: var(--color-accent);
  font-weight: 600;
  gap: 6px;
  text-decoration: none;
}

@media (hover: hover) {
  .links a:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
}

svg {
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}

/* The title needs the space more. */
@media (max-width: 350px) {
  li {
    grid-template-areas:
      'picture text buttons'
      'picture error error'
      'picture links links';
  }

  .buttons {
    flex-direction: column;
  }

  p {
    text-align: right;
  }

  .links {
    column-gap: 18px;
  }
}
</style>
