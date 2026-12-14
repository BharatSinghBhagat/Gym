import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// xfwd keeps the real client IP for the API's rate limiter.
// The Firebase Auth emulator paths are only used in demo mode (tools/demo); harmless otherwise.
const emulator = { target: 'http://127.0.0.1:9099', changeOrigin: true }
const proxy = {
  '/api': { target: 'http://localhost:3000', xfwd: true },
  '/identitytoolkit.googleapis.com': emulator,
  '/securetoken.googleapis.com': emulator,
  '/emulator': emulator,
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  // host: true → also reachable from phones/laptops on the same Wi-Fi
  // allowedHosts → lets a Cloudflare quick tunnel (https://*.trycloudflare.com) reach the server
  // /api → NestJS on :3000, so the web app and API share one origin (and one public tunnel).
  server: { host: true, allowedHosts: ['.trycloudflare.com'], proxy },
  preview: { host: true, allowedHosts: ['.trycloudflare.com'], proxy },
})
