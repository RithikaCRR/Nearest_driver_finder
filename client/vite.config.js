import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base works both when Express serves client/dist at "/" (Render, local)
// and when the build is hosted under a sub-path (e.g. GitHub Pages).
export default defineConfig({
  base: process.env.VITE_BASE ?? './',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
