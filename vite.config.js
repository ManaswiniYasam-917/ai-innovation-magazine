import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// PUBLIC READER BUILD (Port 5173) — Strictly READ-ONLY, zero admin code bundled
// Uses relative base './' so it works on both custom domains and GitHub Pages subpaths
export default defineConfig({
  base: './',
  cacheDir: 'node_modules/.vite-reader',
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  plugins: [
    react(),
    {
      name: 'gh-pages-404-fallback',
      closeBundle() {
        const idx = path.resolve('dist/index.html');
        const fallback = path.resolve('dist/404.html');
        if (fs.existsSync(idx)) {
          fs.copyFileSync(idx, fallback);
        }
      },
    },
  ],
  server: {
    port: 5173,
    host: true,
    open: false,
    proxy: {
      '/api/public': 'http://localhost:3001',
      '/uploads': 'http://localhost:3001',
    },
    watch: {
      awaitWriteFinish: { stabilityThreshold: 250, pollInterval: 100 },
      ignored: ['**/source/**', '**/server/**'],
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: './index.html',
      },
    },
  },
});
