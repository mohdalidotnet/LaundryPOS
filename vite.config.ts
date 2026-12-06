import react from '@vitejs/plugin-react'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/**
 * lucide-react's index files re-export every icon file. If some icon files are missing from node_modules
 * (seen on this machine for the git-* icons), the whole bundle fails. Drop the re-exports whose file is
 * absent, so a damaged install cannot break the POS build. Does nothing on a complete install.
 */
function lucideGuard(): Plugin {
  const NL = '\n'
  return {
    name: 'lucide-guard',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0]
      if (!file.split(String.fromCharCode(92)).join('/').includes('/lucide-react/dist/esm/')) return null
      const here = dirname(file)
      const lines = code.split(NL)
      const kept = lines.filter((line) => {
        const m = line.match(/from '(\.\.?\/[^']+)'/)
        return !m || existsSync(join(here, m[1]))
      })
      return kept.length === lines.length ? null : { code: kept.join(NL), map: null }
    },
  }
}

/** FreshFold POS: counter staff and drivers. Talks to the same Django API as the main app (/api). */
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [lucideGuard(), react()],
    optimizeDeps: { exclude: ['lucide-react'] }, // keep lucide out of pre-bundling so the guard sees its files
    server: {
      port: 5174,
      host: true, // reachable from a phone / tablet / POS terminal on the same network
      proxy: {
        '/api': { target: env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8000', changeOrigin: true },
      },
    },
    preview: { port: 4174, host: true },
  }
})
