import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'
import pkg from './package.json' with { type: 'json' }

// NOTE: @prerenderer/rollup-plugin is incompatible with Vite 8/Rolldown
// (Rolldown does not include HTML in the generateBundle object).
// SEO is handled via react-helmet-async meta tags (og:, twitter:, description).
// Google renders JS and indexes the content. Prerendering can be revisited
// when a Vite 8-compatible prerender plugin becomes available.

export default defineConfig({
  plugins: [react()],
  // Maps are uploaded to Rollbar and deleted by scripts/upload-sourcemaps.mjs; 'hidden' omits the
  // sourceMappingURL comment so browsers never ask for them.
  build: {
    sourcemap: 'hidden',
    // links.html gives /links its own static og:/twitter: tags (crawlers don't run
    // the Helmet-based JS ones) while sharing the same app bundle as index.html.
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        links: resolve(import.meta.dirname, 'links.html'),
      },
    },
  },
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
  },
})
