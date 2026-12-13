/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import pkg from './package.json' with { type: 'json' }

// The deploy workflow's run number goes up by one with every deploy, so nobody has to bump the version by hand.
// Example: "v0.1.27 · a1b2c3d". Local builds show "dev" instead of a number.
function appVersion() {
  const [major, minor] = pkg.version.split('.')
  const build = process.env.GITHUB_RUN_NUMBER
  const sha = process.env.GITHUB_SHA?.slice(0, 7)
  return build ? `v${major}.${minor}.${build}${sha ? ` · ${sha}` : ''}` : `v${major}.${minor} · dev`
}

// Relative base so the build works from any folder, including GitHub Pages.
export default defineConfig({
  base: './',
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(appVersion()) },
  // Several tests simulate whole seasons, which can take more than the default 5s on a slow runner.
  test: { testTimeout: 30_000 },
})
