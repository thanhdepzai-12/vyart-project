import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  base: './',
  plugins: [react()],
  resolve: { dedupe: ['react', 'react-dom'] },
  server: {
    port: 5174,
    strictPort: true,
    fs: {
      allow: [
        fileURLToPath(new URL('.', import.meta.url)),
        fileURLToPath(new URL('../../src/photobooth/photoTray.js', import.meta.url)),
        fileURLToPath(new URL('../../src/photobooth/photoTray.css', import.meta.url)),
        fileURLToPath(new URL('../../src/components/common/FileUpload.jsx', import.meta.url)),
        fileURLToPath(new URL('../../src/styles/file-upload.css', import.meta.url)),
      ],
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'chrome130',
  },
});
