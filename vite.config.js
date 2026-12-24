import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      // Two pages: Dottle at / and Pie-Flaggle at /pie/
      input: { main: 'index.html', pie: 'pie/index.html' },
    },
  },
})
