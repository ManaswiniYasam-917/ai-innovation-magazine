import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// SEPARATE ADMIN PANEL BUILD (Port 5174) — Never linked from the public reader
export default defineConfig({
  cacheDir: 'node_modules/.vite-admin',
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  plugins: [
    react(),
    {
      name: 'admin-root-redirect',
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          if (req.url === '/' || req.url === '/admin' || req.url === '/admin/') {
            req.url = '/admin.html';
          }
          next();
        });
      },
    },
  ],
  server: {
    port: 5174,
    host: true,
    open: false,
    proxy: {
      '/api': 'http://localhost:3001',
      '/uploads': 'http://localhost:3001',
    },
    watch: {
      awaitWriteFinish: { stabilityThreshold: 250, pollInterval: 100 },
      ignored: ['**/source/**', '**/server/**'],
    },
  },
  build: {
    outDir: 'dist-admin',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        admin: './admin.html',
      },
    },
  },
});
