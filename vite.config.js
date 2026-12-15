
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/voice': {
        target: 'https://veyora-gateway.onrender.com',
        changeOrigin: true,
        secure: true,
      },
    },
  },
})
