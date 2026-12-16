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
    rolldownOptions: {
      output: {
        strictExecutionOrder: true,
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 100,
            },
            {
              name: 'video',
              test: /node_modules[\\/]@videojs[\\/]/,
              priority: 90,
            },
            {
              name: 'vendor',
              test: (id: string) =>
                id.includes('node_modules') &&
                !id.includes('node_modules/@douyinfe/') &&
                !id.includes('node_modules/@videojs/') &&
                !/node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(
                  id
                ),
              priority: 85,
            },
            {
              name: 'semi-form',
              test: /node_modules[\\/]@douyinfe[\\/]semi-(?:ui|foundation)[\\/]lib[\\/]es[\\/](?:form|input|inputNumber|select|checkbox|radio|datePicker|switch|slider|timePicker|treeSelect|cascader|autoComplete|upload|tagInput)[\\/]/,
              priority: 82,
              includeDependenciesRecursively: false,
            },
            {
              name: 'semi-table',
              test: /node_modules[\\/]@douyinfe[\\/]semi-(?:ui|foundation)[\\/]lib[\\/]es[\\/]table[\\/]/,
              priority: 81,
              includeDependenciesRecursively: false,
            },
            {
              name: 'semi',
              test: /node_modules[\\/]@douyinfe[\\/]/,
              priority: 80,
              includeDependenciesRecursively: false,
            },
          ],
        },
      },
    },
  },
});
