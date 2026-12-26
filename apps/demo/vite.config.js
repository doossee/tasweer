import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import tasweer from 'tasweer'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [tasweer(), react(), tailwindcss()],
  server: { port: 5273, strictPort: true },
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
})
