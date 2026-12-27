import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    // The captcha is a custom element and not a Vue component.
    vue({ template: { compilerOptions: { isCustomElement: (tag) => tag === 'altcha-widget' } } }),
  ],
  cacheDir: '/tmp/vite',
  build: {
    // The small fonts would otherwise be loaded with every own cover, and not only when a text needs them.
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
    // three.js is larger than usual, but only loaded when a cover is made.
    chunkSizeWarningLimit: 600,
  },
  server: {
    host: true,
    port: 3000,
    strictPort: true,
    proxy: {
      // The host stays as the browser sent it, just like in production.
      '/api': { target: process.env.BACKEND_URL ?? 'http://localhost:3000', changeOrigin: false },
    },
  },
  test: {
    name: 'frontend',
    environment: 'jsdom',
  },
})
