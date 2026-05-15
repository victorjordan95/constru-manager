import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'
import Prerenderer from '@prerenderer/rollup-plugin'
import PuppeteerRenderer from '@prerenderer/renderer-puppeteer'

export default defineConfig({
  plugins: [
    react(),
    Prerenderer({
      routes: ['/'],
      renderer: new PuppeteerRenderer({
        headless: true,
        renderAfterTime: 1000,
      }),
    }),
  ],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  test: {
    environment: 'node',
  },
})
