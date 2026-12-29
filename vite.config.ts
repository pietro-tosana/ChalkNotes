// SPDX-License-Identifier: AGPL-3.0-only
/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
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

/** The community server (server/), e.g. https://api.example.org: without it that part of the app is hidden. */
const community = (process.env.COMMUNITY_URL ?? '').replace(/\/+$/, '');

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

/**
 * The card a chat shows under a shared link (a beta travels after the `#`, which no server sees, so
 * it is the same for all). It needs full addresses: the GitHub Pages site of the repository that
 * builds, or `SITE_URL`; a build that knows neither has no picture.
 */
function linkPreview(): Plugin {
  const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? '').split('/');
  const site = process.env.SITE_URL ?? (owner && repo ? `https://${owner.toLowerCase()}.github.io/${repo}/` : '');
  const meta = (property: string, content: string) => ({ tag: 'meta', attrs: { property, content }, injectTo: 'head' as const });
  return {
    name: 'link-preview',
    transformIndexHtml: () => [
      meta('og:type', 'website'),
      meta('og:site_name', 'ChalkNotes'),
      meta('og:title', 'ChalkNotes: climbing beta, move by move'),
      meta('og:description', 'Open it to see every hold and play the sequence. Free, no sign-up.'),
      ...(site ? [meta('og:image', new URL('pwa-512.png', site).href)] : []),
    ],
  };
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
    // The community server (server/): without it the app is the personal notebook alone.
    __COMMUNITY_URL__: JSON.stringify(community),
    __COMMUNITY_CONTACT__: JSON.stringify(process.env.COMMUNITY_CONTACT || process.env.FEEDBACK_TO || ''),
  },
  plugins: [
    react(),
    tailwindcss(),
    linkPreview(),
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
        // mjs: the map's worker (MapLibre), loaded on its own.
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,jpg,woff2,webmanifest}'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        // The map tiles and the crag catalog are cached as they are seen, so a crag looked at
        // once at home is still on the map at the crag without a connection.
        runtimeCaching: [
          {
            // OpenFreeMap: the TileJSON names this week's tiles, so it is asked first.
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\/planet$/,
            handler: 'NetworkFirst',
            options: { cacheName: 'map-index', networkTimeoutSeconds: 4, expiration: { maxEntries: 4 } },
          },
          {
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\/.+/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'map-tiles',
              expiration: { maxEntries: 2500, maxAgeSeconds: 60 * 24 * 3600, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/s3\.amazonaws\.com\/elevation-tiles-prod\/.+/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'map-relief',
              expiration: { maxEntries: 1500, maxAgeSeconds: 120 * 24 * 3600, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          // Public betas seen once stay readable without signal; the profile's own calls never are cached.
          ...(community
            ? [
                {
                  urlPattern: new RegExp(`^${community.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/v1/(places|betas)`),
                  handler: 'NetworkFirst' as const,
                  options: { cacheName: 'community', networkTimeoutSeconds: 6, expiration: { maxEntries: 300, maxAgeSeconds: 30 * 24 * 3600, purgeOnQuotaError: true } },
                },
              ]
            : []),
          {
            // Our crag catalog (rebuilt yearly): shown at once from the cache, refreshed behind.
            urlPattern: ({ url }) => url.pathname.includes('/catalog/') && url.pathname.endsWith('.json'),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'crag-catalog', expiration: { maxEntries: 600, purgeOnQuotaError: true } },
          },
        ],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: atRoot ? [/\/dev\//] : [],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'server/**/*.test.ts'],
    setupFiles: ['fake-indexeddb/auto'],
  },
});
