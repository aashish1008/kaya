/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

// Shown in Settings (CLAUDE.md: the version lives in package.json).
const VERSION = (
  JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
    version: string;
  }
).version;

// GitHub Pages serves the app from https://<user>.github.io/kaya/
const BASE = '/kaya/';

export default defineConfig({
  base: BASE,
  define: { __APP_VERSION__: JSON.stringify(VERSION) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: BASE,
        name: 'Kaya',
        short_name: 'Kaya',
        description: 'Personal gym and nutrition log. Offline, on your phone only.',
        lang: 'en-SG',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        theme_color: '#0E0F11',
        background_color: '#0E0F11',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'maskable-icon-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // Precache everything so the app works with zero network after first load.
        // v0.5.2: the 3D man (glb) and the local Draco decoder (wasm) work offline too.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff,woff2,webmanifest,json,glb,wasm}'],
        // iOS keeps the launch image it needs when the app is added; no need to cache all 13.
        globIgnores: ['**/splash/**'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: `${BASE}index.html`,
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  test: {
    globals: true,
    css: false,
    // Pure logic runs in plain Node (fast); only UI tests pay for jsdom.
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          setupFiles: ['./src/test/indexeddb.ts'],
          include: [
            'src/domain/**/*.test.ts',
            'src/lib/**/*.test.ts',
            'src/db/**/*.test.ts',
            'src/features/**/*.test.ts',
            'src/stores/**/*.test.ts',
          ],
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          setupFiles: ['./src/test/indexeddb.ts', './src/test/setup.ts'],
          include: ['src/**/*.test.tsx', 'src/pwa/**/*.test.ts'],
        },
      },
    ],
  },
});
