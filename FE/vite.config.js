import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Forward API calls to the CE-2 Express backend (npm start in CE-2, port 3000)
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
})
