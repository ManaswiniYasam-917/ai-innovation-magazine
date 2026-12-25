import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// PUBLIC READER BUILD (Port 5173) — Strictly READ-ONLY, zero admin code bundled
export default defineConfig({
  cacheDir: 'node_modules/.vite-reader',
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  plugins: [react()],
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
