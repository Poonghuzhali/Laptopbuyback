import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

function emitApiConfig() {
  return {
    name: 'emit-api-config',
    closeBundle() {
      const apiUrl = (process.env.VITE_API_URL || 'https://lappify-api.onrender.com').replace(/\/$/, '')
      writeFileSync(
        resolve(__dirname, 'dist/api-config.json'),
        `${JSON.stringify({ apiUrl }, null, 2)}\n`,
      )
    },
  }
}

export default defineConfig({
  plugins: [react(), emitApiConfig()],
  server: {
    port: 5173,
    host: '127.0.0.1',
    proxy: {
      '/api': { target: 'http://127.0.0.1:8000', changeOrigin: true },
      '/media': { target: 'http://127.0.0.1:8000', changeOrigin: true },
    },
  },
})
