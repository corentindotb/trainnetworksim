import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
export default defineConfig({ base: './', define: { __VERSION__: JSON.stringify(version) }, build: { target: 'chrome130', chunkSizeWarningLimit: 3000, outDir: 'dist', emptyOutDir: true }, worker: { format: 'es' }, server: { port: 5199 } });
