import { defineConfig } from 'vite'
import preact from '@preact/preset-vite'

export default defineConfig({
  plugins: [preact()],
  // GitHub Pages: set base to '/lplocker/' if hosted at user.github.io/lplocker/
  // For a root-level custom domain or user/org page, use base: '/'
  base: '/lplocker/',
  build: {
    target: 'es2020',
    outDir: 'dist',
  },
})
