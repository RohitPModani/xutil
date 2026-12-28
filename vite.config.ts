import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  root:'.',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // main.tsx registers the worker itself so it can poll for new builds.
      injectRegister: null,
      includeAssets: ['cog_dark.svg', 'cog_light.svg', 'robots.txt', 'apple-touch-icon.png'],
      workbox: {
        // Mermaid's layout engines and diagram types (several MB) are only
        // needed on the Mermaid page, so they are not downloaded up front on
        // every first visit. They are cached the first time that page loads.
        globIgnores: [
          '**/*Diagram-*.js',
          '**/*-definition-*.js',
          '**/{mermaid.core,elk,cytoscape.esm,cynefin,dagre,cose-bilkent,katex,bpmnIcons,swimlanes,render,sizeCapture,grid,diagram}-*.js',
          '**/chunk-[A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9][A-Z0-9]-*.js',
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
            options: { precacheFallback: { fallbackURL: 'index.html' } },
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
        id: '/',
        lang: 'en',
        categories: ['utilities', 'productivity', 'education', 'finance'],
        short_name: 'XUtil',
        description: 'Over 1,000 free tools and calculators that run on your device, with or without a connection.',
        theme_color: '#0e1518',
        background_color: '#0e1518',
        display: 'standalone',
        start_url: '/',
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
  css: {
    postcss: './postcss.config.js',
  },
  build: {
    outDir: 'dist',
  },
})
