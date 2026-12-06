import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    },
  },
  preview: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    },
  },
  optimizeDeps: {
    exclude: ['occt-import-js', '@dimforge/rapier3d-compat'],
  },
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three', 'three-mesh-bvh', 'three-bvh-csg'],
          r3f: ['@react-three/fiber', '@react-three/drei'],
          rapier: ['@dimforge/rapier3d-compat'],
          monaco: ['monaco-editor', '@monaco-editor/react'],
          javaparser: ['java-parser'],
          ui: ['motion', '@phosphor-icons/react', '@radix-ui/react-dialog', '@radix-ui/react-tooltip', 'sonner'],
        },
      },
    },
  },
});
