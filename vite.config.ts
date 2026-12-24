/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// BASE_PATH lets the same build work at a domain root (Cloudflare Pages)
// or under /<repo>/ (GitHub Pages).
const base = process.env.BASE_PATH ?? '/'
// `npm run build:native` (store app): files ship inside the app, so no service worker.
const native = process.env.NATIVE === '1'

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      disable: native,
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'SHEA',
        short_name: 'SHEA',
        description: 'SHEA, your Smart Health & Exercise Assistant: workout log, food log and coach',
        theme_color: '#0e0e10',
        background_color: '#0e0e10',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,wasm,ico,webmanifest}'],
        navigateFallback: 'index.html',
        // Lets a page left open across a release keep working.
        importScripts: ['keep-old-files.js'],
        globIgnores: ['**/node_modules/**/*', 'keep-old-files.js'],
      },
    }),
  ],
  test: {
    environment: 'node',
    setupFiles: ['./src/test/setup.ts'],
  },
})
