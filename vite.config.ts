import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const DEV_SW_VIRTUAL = '/@vite-plugin-pwa/pwa-entry-point-loaded';
const RESOLVED_DEV_SW_VIRTUAL = `\0${DEV_SW_VIRTUAL}`;
const SELF_UNREGISTER_SW_SCRIPT = `self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      if (self.caches) {
        const keys = await self.caches.keys();
        await Promise.all(keys.map((k) => self.caches.delete(k)));
      }
      await self.registration.unregister();
    } catch {}
  })());
});
`;

function pwaDevSafeGuardPlugin(): Plugin {
  return {
    name: 'pwa-dev-safe-guard',
    apply: 'serve',
    enforce: 'pre',
    resolveId(id) {
      if (id === DEV_SW_VIRTUAL || id === RESOLVED_DEV_SW_VIRTUAL) {
        return RESOLVED_DEV_SW_VIRTUAL;
      }
      return null;
    },
    load(id) {
      if (id === DEV_SW_VIRTUAL || id === RESOLVED_DEV_SW_VIRTUAL) {
        return 'export default function registerDevSW() {}\n';
      }
      return null;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        if (pathname === DEV_SW_VIRTUAL) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end('export default function registerDevSW() {}\n');
          return;
        }
        if (pathname === '/dev-sw.js' || pathname === '/sw.js') {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(SELF_UNREGISTER_SW_SCRIPT);
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      pwaDevSafeGuardPlugin(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png'],
        manifest: {
          id: '/',
          name: 'CellularPOS - Mobile Shop Inventory & POS System',
          short_name: 'CellularPOS',
          description: 'Comprehensive mobile retail inventory management software with IMEI tracking, point of sale billing, repair ticketing, and stock analytics.',
          theme_color: '#0f172a',
          background_color: '#0f172a',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          navigateFallbackDenylist: [/^\/__/],
        },
        devOptions: {
          // Disabled in dev because Vite 8's client throws TypeError on import.meta.hot.send before WS connects (or when HMR is disabled)
          enabled: false,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
