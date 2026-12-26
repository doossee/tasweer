import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import tasweer from 'tasweer'
import { defineConfig } from 'vite'

/** The demo site this editor shows while it is itself being edited. See scripts/self.js. */
const DEMO = 'http://localhost:5274'

export default defineConfig({
  // The plugin serves the build under /__tasweer/ of any project, so paths stay relative.
  base: './',
  plugins: [tasweer(), react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
  build: { outDir: '../tasweer/dist', emptyOutDir: true, assetsInlineLimit: 0, rollupOptions: { input: ['index.html', 'desktop.html'] } },
  server: {
    port: 5373,
    strictPort: true,
    proxy: { '/demo': { target: DEMO, changeOrigin: true, ws: true, headers: { origin: DEMO } } },
  },
})
