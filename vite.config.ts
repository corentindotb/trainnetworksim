import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { target: 'chrome130', chunkSizeWarningLimit: 3000, outDir: 'dist', emptyOutDir: true }, worker: { format: 'es' }, server: { port: 5199 } });
