import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Served from the domain root on Cloudflare Pages (lintwick.pages.dev), so
// assets resolve against `/` in both dev and production. This used to switch
// to '/syntax-inspector/' under GitHub Actions, back when the site was also
// published to GitHub Pages under the repo path — that deploy is gone, and
// the hardcoded path had already broken it when the repo was renamed.
export default defineConfig({
  base: '/',
  plugins: [react()],
  // Pinned because the README documents this port and the backend's CORS
  // allowlist names it explicitly. Left unset, Vite picks 5173 and the docs
  // are quietly wrong.
  server: { port: 3030 },
  // ES-module workers so the worker can lazy-import language checkers via
  // dynamic import(). IIFE (Vite's default) doesn't support code splitting.
  worker: { format: 'es' },
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
    global: 'globalThis',
  },
  optimizeDeps: {
    include: ['@babel/parser', 'css-tree', 'js-yaml'],
  },
  resolve: {
    alias: {
      // node-sql-parser and a few other deps reference Node-only modules
      // (path, fs) in code paths the browser never reaches. Point to an
      // empty stub so the bundler doesn't try to resolve them.
      path: new URL('./src/_empty-stub.js', import.meta.url).pathname,
      fs:   new URL('./src/_empty-stub.js', import.meta.url).pathname,
    },
  },
})
