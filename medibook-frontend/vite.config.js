import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/tests/setup.js',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: [
        'src/pages/login/**',
        'src/pages/appointments/**',
        'src/pages/patientDashboard/**',
        'src/pages/providerDashboard/**',
        'src/pages/adminDashboard/**',
        'src/pages/medicalRecord/**',
        'src/components/api.js',
        'src/App.jsx',
      ],
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8080', changeOrigin: true },
    },
  },
})