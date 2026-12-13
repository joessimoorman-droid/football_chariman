/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Relative base so the build works from any folder, including GitHub Pages.
export default defineConfig({
  base: './',
  plugins: [react()],
  // Several tests simulate whole seasons, which can take more than the default 5s on a slow runner.
  test: { testTimeout: 30_000 },
})
