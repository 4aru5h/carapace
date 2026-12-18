import { defineConfig } from 'vite';

// A static site: index.html at the root, everything bundled into dist/ with hashed names.
// No inline scripts or styles end up in the HTML, so the strict CSP in vercel.json holds.
export default defineConfig({
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    modulePreload: { polyfill: false },
  },
});
