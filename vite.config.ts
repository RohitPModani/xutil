import { existsSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
// @ts-expect-error plain JavaScript, shared with the build scripts
import { localeOf, vitePlugin } from './scripts/i18n.mjs'

// One language per build (scripts/build.mjs). `npm run dev` has them all: /de, /es and so on.
const lang = process.env.XUTIL_LANG ?? 'en'
const { tag, prefix } = localeOf(lang)
// Where the worker and the manifest go: dist/ or dist/de/.
const dir = prefix ? `${lang}/` : ''

// https://vite.dev/config/
export default defineConfig({
  root:'.',
  plugins: [
    vitePlugin(lang),
    // `npm run preview` finds /de/loan-calculator/index.html as the live server does, not the English app.
    {
      name: 'preview-folders',
      configurePreviewServer(server) {
        server.middlewares.use((req, _res, next) => {
          const [path, query] = (req.url ?? '').split('?')
          if (path !== '/' && existsSync(`dist${decodeURI(path)}/index.html`)) req.url = `${path.replace(/\/$/, '')}/${query ? `?${query}` : ''}`
          next()
        })
      },
    },
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // A language's worker looks after its own pages and none of the others.
      filename: `${dir}sw.js`,
      scope: `/${dir}`,
      manifestFilename: `${dir}manifest.webmanifest`,
      // main.tsx registers the worker itself so it can poll for new builds.
      injectRegister: null,
      includeAssets: ['cog_dark.svg', 'cog_light.svg', 'robots.txt', 'apple-touch-icon.png'],
      workbox: {
        // Relative to the worker, which is a folder down in every language but English.
        ...(dir && {
          manifestTransforms: [
            async (entries) => ({ manifest: entries.map((e) => ({ ...e, url: e.url === 'index.html' ? `/${dir}index.html` : `/${e.url}` })), warnings: [] }),
          ],
        }),
        // Mermaid's layout engines and diagram types (several MB) are only
        // needed on the Mermaid page, so they are not downloaded up front on
        // every first visit. They are cached the first time that page loads.
        globIgnores: [
          '**/*Diagram-*.js',
          '**/*-definition-*.js',
          '**/{mermaid.core,elk,cytoscape.esm,cynefin,dagre,cose-bilkent,katex,bpmnIcons,swimlanes,render,sizeCapture,grid,diagram}-*.js',
          '**/chunk-[A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9]-*.js',
          // The PDF reader, the PDF password library, the HEIC decoder and the MP3 encoder (3 MB together) serve a few tools each: fetched and cached when one of those first runs.
          '**/{pdfjs,pdf-password,libheif-bundle,lamejs}-*.js',
        ],
        // Pages come from the network whenever it answers, so a deploy shows on the
        // next page load instead of after the new worker has precached every file.
        // Offline, every page gets the precached app shell, which matches the
        // precached chunks (a cached copy of an older page would not).
        navigateFallback: null,
        // Otherwise the precache answers `/` with its copy of index.html.
        directoryIndex: null,
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === 'navigate',
            handler: 'NetworkOnly',
            options: { precacheFallback: { fallbackURL: dir ? `/${dir}index.html` : 'index.html' } },
          },
          {
            urlPattern: ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith('/assets/'),
            handler: 'CacheFirst',
            options: { cacheName: 'assets-on-demand', expiration: { maxEntries: 200 } },
          },
        ],
      },
      manifest: {
        name: 'XUtil: free tools and calculators',
        id: prefix || '/',
        lang: tag,
        scope: '/',
        categories: ['utilities', 'productivity', 'education', 'finance'],
        short_name: 'XUtil',
        description: 'Over 1,000 free tools and calculators that run on your device, with or without a connection.',
        theme_color: '#0e1518',
        background_color: '#0e1518',
        display: 'standalone',
        start_url: `/${dir}`,
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
    }),
  ],
  worker: { plugins: () => [vitePlugin(lang)] },
  css: {
    postcss: './postcss.config.js',
  },
  // Loaded only when their tool first runs. Named here so the dev server has them ready and does not reload the page at that moment.
  optimizeDeps: { include: ['@cantoo/pdf-lib', '@breezystack/lamejs', 'libheif-js/libheif-wasm/libheif-bundle.mjs'] },
  build: {
    outDir: 'dist',
    // Names for two libraries whose chunks would otherwise be called "pdf" and "index", so the list above can leave them out.
    rollupOptions: { output: { manualChunks: (id) => (id.includes('/pdfjs-dist/') ? 'pdfjs' : id.includes('/@cantoo/pdf-lib/') ? 'pdf-password' : undefined) } },
  },
})
