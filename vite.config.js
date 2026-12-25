import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readdirSync } from 'node:fs'
import { loaderPaintedStartupPreloads } from './scripts/startup-preloads.mjs'

const reelsFonts = {
  name: 'reels-site-fonts',
  resolveId(id) { if (id === 'virtual:reels-fonts') return '\0virtual:reels-fonts' },
  load(id) {
    if (id !== '\0virtual:reels-fonts') return
    const fonts = readdirSync(new URL('./public/fonts/', import.meta.url), { withFileTypes: true })
      .filter(entry => entry.isFile() && /\.(ttf|otf|woff2?)$/i.test(entry.name))
      .map(({ name }) => ({
        label: name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2'),
        url: '/fonts/' + encodeURIComponent(name),
      }))
    return 'export default ' + JSON.stringify(fonts)
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), reelsFonts, loaderPaintedStartupPreloads(), {
    name: 'dubplates-noindex-document',
    enforce: 'post',
    generateBundle(_, bundle) {
      const document = bundle['index.html'];
      if (document) document.source = String(document.source).replace(
        /<link\b(?=[^>]*rel="stylesheet")(?=[^>]*href="\/assets\/)[^>]*>/g,
        (link) => link.replace('rel="stylesheet"', 'rel="preload" as="style"').replace('>', ' data-nonblocking-style>'),
      );
      if (document) this.emitFile({
        type: 'asset',
        fileName: 'dubplates.html',
        source: String(document.source).replace('<head>', '<head>\n  <meta name="robots" content="noindex, nofollow, noarchive" />\n  <meta name="referrer" content="no-referrer" />'),
      });
    },
  }],
  build: {
    rollupOptions: { input: { index: 'index.html', flight: 'game5/index.html', ink: 'veiled-game.html', ai2027: 'ai-2027.html' } },
  },
  optimizeDeps: {
    include: ['@appletosolutions/reactbits'],
  },
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:3001',
      '/uploads': 'http://127.0.0.1:3001'
    }
  }
})
