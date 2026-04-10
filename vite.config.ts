import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [
    tailwindcss(),
  ],
  build: {
    target: 'esnext',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@babylonjs/core') || id.includes('@babylonjs/gui') || id.includes('@babylonjs/materials')) {
            return 'babylon';
          }
        },
      },
    },
  },
  optimizeDeps: {
    exclude: ['@babylonjs/havok'],
  },
});
