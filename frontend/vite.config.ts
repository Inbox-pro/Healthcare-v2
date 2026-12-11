import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxyTarget = env.VITE_API_URL || process.env.VITE_API_URL || 'http://127.0.0.1:5000';

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
          secure: false,
        },
      },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify - file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      rollupOptions: {
        output: {
          // Only the vendor code every page needs is grouped, matched by exact package name.
          // The old substring rules (id.includes('react')) pulled React modules into the charts
          // chunk, so every page preloaded all of recharts; and they put every translation file
          // in one chunk. Recharts is now split by Vite with the lazy pages that use it, and
          // translations other than English load on demand (src/i18n/index.ts).
          manualChunks(id) {
            const pkg = id.split(/[\\/]node_modules[\\/]/)[1];
            if (!pkg) return undefined;
            if (/^(react|react-dom|scheduler)[\\/]/.test(pkg)) return 'vendor-react';
            if (/^(i18next|react-i18next)[\\/]/.test(pkg)) return 'vendor-i18n';
            if (/^lucide-react[\\/]/.test(pkg)) return 'vendor-icons';
            return undefined;
          },
        },
      },
      chunkSizeWarningLimit: 650,
    },
  };
});