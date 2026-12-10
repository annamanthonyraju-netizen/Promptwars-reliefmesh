import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Optional Gemini helper (npm run explain). Harmless when not running.
      '/api': 'http://localhost:8787',
    },
  },
})
