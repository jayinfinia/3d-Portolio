import { defineConfig } from 'vite';
// Relative base: the build works at a domain root, in a GitHub Pages subfolder, or on any static host.
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900, rolldownOptions: { input: { home: 'index.html', sonora: 'sonora-01/index.html', mono: 'mono-01/index.html' } } },
  worker: { format: 'es' },
});
