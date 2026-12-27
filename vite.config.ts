import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Inlines the small built CSS bundle into dist/index.html so mobile devices
 * do not suffer an extra render-blocking network round-trip before painting <h1>.
 */
function inlineBuiltCssPlugin(): Plugin {
  return {
    name: 'inline-built-css',
    apply: 'build',
    enforce: 'post',
    generateBundle(_opts, bundle) {
      const htmlAsset = bundle['index.html'];
      if (!htmlAsset || htmlAsset.type !== 'asset' || typeof htmlAsset.source !== 'string') return;
      let html = htmlAsset.source;
      for (const [fileName, item] of Object.entries(bundle)) {
        if (fileName.endsWith('.css') && item.type === 'asset' && typeof item.source === 'string') {
          const escaped = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const linkRegex = new RegExp(`<link[^>]*href=["']\\.?\\/?${escaped}["'][^>]*>`, 'i');
          if (linkRegex.test(html)) {
            html = html.replace(linkRegex, `<style>${item.source}</style>`);
          }
        }
      }
      htmlAsset.source = html;
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), inlineBuiltCssPlugin()],
  base: './',
  esbuild: {
    legalComments: 'none',
  },
  build: {
    target: 'es2022',
    minify: 'esbuild',
    sourcemap: true,
    modulePreload: {
      resolveDependencies: (_filename, deps) =>
        deps.filter((dep) => !dep.includes('vendor-pdf') && !dep.endsWith('.css')),
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Keep Vite preload and CJS helpers inside vendor-react so index never pulls vendor-pdf
          if (
            id.includes('vite/preload-helper') ||
            id.includes('vite/dynamic-import-helper') ||
            id.includes('commonjsHelpers')
          ) {
            return 'vendor-react';
          }
          if (id.includes('node_modules')) {
            if (
              id.includes('react-dom') ||
              id.includes('/react/') ||
              id.includes('\\react\\') ||
              id.includes('scheduler')
            ) {
              return 'vendor-react';
            }
            if (
              id.includes('firestore') ||
              id.includes('webchannel-wrapper')
            ) {
              return 'vendor-firestore';
            }
            if (id.includes('firebase') || id.includes('@firebase')) {
              return 'vendor-firebase-auth';
            }
            if (
              id.includes('jspdf') ||
              id.includes('html2canvas') ||
              id.includes('canvg') ||
              id.includes('dompurify') ||
              id.includes('stackblur-canvas') ||
              id.includes('core-js') ||
              id.includes('rgbcolor') ||
              id.includes('svg-pathdata') ||
              id.includes('fflate') ||
              id.includes('pako') ||
              id.includes('/raf/') ||
              id.includes('\\raf\\') ||
              id.includes('@babel/runtime')
            ) {
              return 'vendor-pdf';
            }
          }
        },
      },
    },
  },
  server: {
    port: 5173,
    host: true,
  },
});
