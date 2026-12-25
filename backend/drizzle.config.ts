import { defineConfig } from 'drizzle-kit'

// Used by `make migration`. Paths start at the project folder.
export default defineConfig({
  dialect: 'postgresql',
  schema: './backend/src/schema.ts',
  out: './backend/migrations',
})
