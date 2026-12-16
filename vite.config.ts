// SPDX-License-Identifier: MPL-2.0
/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const version: string = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;
/** 'beta' = the stable link for testers (main), 'preview' = every push to dev (served under /dev/). */
const channel = process.env.APP_CHANNEL ?? 'local';
/** The build served at the site root must leave /dev/ to the preview's own service worker. */
const atRoot = process.env.PAGES_ROOT === '1';

/** Short commit + build time, shown in the app to check which version a device runs. */
function buildId(): string {
  let sha = process.env.GITHUB_SHA?.slice(0, 7);
  if (!sha) {
    try {
      sha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    } catch {
      sha = 'local';
    }
  }
  return `${sha} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export default defineConfig({
  // Relative base: the build works from any sub-path (e.g. GitHub Pages /chalknotes/).
  base: './',
  define: {
    __BUILD_ID__: JSON.stringify(buildId()),
    __APP_VERSION__: JSON.stringify(version),
    __APP_CHANNEL__: JSON.stringify(channel),
    // The preview under /dev/ keeps its own data; whatever is served at the root keeps the original.
    __DB_NAME__: JSON.stringify(channel === 'preview' && !atRoot ? 'chalknotes-dev' : 'chalknotes'),
    __FEEDBACK_KEY__: JSON.stringify(process.env.FEEDBACK_KEY ?? ''),
    __FEEDBACK_TO__: JSON.stringify(process.env.FEEDBACK_TO ?? ''),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // 'prompt': never reload the app by itself while the user is editing.
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        // The dev preview gets its own name, so the two Home Screen icons can be told apart.
        name: channel === 'preview' ? 'ChalkNotes (dev)' : 'ChalkNotes',
        short_name: channel === 'preview' ? 'CN dev' : 'ChalkNotes',
        description: 'The digital notebook for working out the beta of your climbing projects.',
        lang: 'en',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#f4ecd9',
        theme_color: '#f4ecd9',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff2,webmanifest}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: atRoot ? [/\/dev\//] : [],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    setupFiles: ['fake-indexeddb/auto'],
  },
});
