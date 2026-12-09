import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

// Version of the built frontend (bumped with the backend by `npm run release`).
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.ico', 'favicon-32.png', 'apple-touch-icon.png',
        'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
      ],
      manifest: {
        name: 'MTG Collector',
        short_name: 'MTG Collector',
        description: 'Inventaire et valorisation de collection Magic: The Gathering',
        start_url: '/',
        display: 'standalone',
        background_color: '#17181a',
        theme_color: '#17181a',
        // `any` et `maskable` séparés : le logo est un disque plein-bord, déclaré
        // maskable tel quel Android en rognerait l'anneau doré. La variante
        // maskable porte le logo réduit sur fond opaque (zone de sécurité).
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Précache l'app shell -> chargement offline de l'interface.
        // Pas de cache des réponses /api (données authentifiées, multi-utilisateur).
        // La copie hors ligne (collection, wishlist) est rangée par l'application : src/offline.js.
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        // woff2 uniquement (pas les .svg/.ttf/.eot legacy des fonts d'icônes, lourds)
        globPatterns: ['**/*.{js,css,html,png,ico,woff2}'],
        maximumFileSizeToCacheInBytes: 700 * 1024,
      },
    }),
  ],
  server: {
    port: 3000,
    proxy: {
      '/api': process.env.API_URL || 'http://localhost:3001', // API_URL : test de bout en bout (e2e/)
    },
  },
});
