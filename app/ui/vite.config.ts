import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 1420,
    strictPort: true,
    fs: {
      // The Fluent files stay at the repository root, outside this package.
      // They are imported as text and bundled at build time; nothing else outside app/ui is served.
      allow: [
        fileURLToPath(new URL('.', import.meta.url)),
        fileURLToPath(new URL('../../locales', import.meta.url)),
      ],
    },
  },
  build: {
    // The oldest supported webviews (ARCHITECTURE §14): WebView2 and WebKitGTK are newer than these.
    target: ['chrome111', 'safari16.4'],
    minify: !process.env.TAURI_ENV_DEBUG,
    sourcemap: Boolean(process.env.TAURI_ENV_DEBUG),
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    // Every test mounts the whole app; 5 s is tight when the suite runs in parallel on CI.
    testTimeout: 15_000,
  },
})
