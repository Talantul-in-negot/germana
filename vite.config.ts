/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Deployed under a sub-path (GitHub Pages: /wortpfad/)? Set VITE_BASE=/wortpfad/ when building.
// The default './' (relative) works at any path, which is enough with the hash router.
const base = process.env.VITE_BASE || './'

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Lexi Path – Deutsch lernen',
        short_name: 'Lexi',
        description: 'Învață germana din propriile tale liste de cuvinte.',
        lang: 'ro',
        theme_color: '#2b7560',
        background_color: '#fff8ec',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        // precache the whole app shell: after the first visit it launches in airplane mode
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // motorul comun al robotelului (încărcat doar când o căutare nu găsește nimic): odată adus, merge și offline
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname === '/shared/robotel.v2.js',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'robotel-comun', expiration: { maxEntries: 2 } },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: { provider: 'v8', include: ['src/core/**'], reporter: ['text'] },
  },
})
