import { createRequire } from 'node:module';
import react from '@vitejs/plugin-react';
import { semiTheming } from '@douyinfe/semi-vite-plugin';
import { defineConfig } from 'vite';

const require = createRequire(import.meta.url);
const root = import.meta.dirname;

// https://vite.dev/config/
export default defineConfig({
  root,
  plugins: [
    react(),
    semiTheming({
      theme: '@semi-bot/semi-theme-velo',
      include: require.resolve('@semi-bot/semi-theme-velo/scss/local.scss'),
    }),
  ],
  resolve: {
    alias: {
      '@': `${root}/src`,
      '@velo/shared': `${root}/../shared/index.ts`,
    },
  },
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
    },
    allowedHosts: ['5173.djwl.top'],
  },
  build: {
    cssMinify: 'esbuild',
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return;
          if (id.includes('node_modules/@videojs/')) return 'videojs';
          if (
            id.includes('node_modules/react-dom/') ||
            id.includes('node_modules/react/') ||
            id.includes('node_modules/scheduler/')
          )
            return 'react';
        },
      },
    },
  },
});
