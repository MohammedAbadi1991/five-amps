import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import react from '@vitejs/plugin-react'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

// Writes dist/sw.js after the build: the service worker with the list of built
// files, so the app shell opens with no connection.
function serviceWorker(): Plugin {
  let outDir = 'dist'
  return {
    name: 'five-amps-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      const files: string[] = []
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const full = join(dir, name)
          if (statSync(full).isDirectory()) walk(full)
          else files.push('/' + relative(outDir, full).replaceAll('\\', '/'))
        }
      }
      walk(outDir)
      // .woff files are the fallback for browsers without woff2; none of them has service workers.
      const shell = files.filter((f) => f !== '/sw.js' && !f.endsWith('.map') && !f.endsWith('.woff')).sort()
      const hash = createHash('sha256')
      for (const f of shell) hash.update(f).update(readFileSync(join(outDir, f)))
      const version = hash.digest('hex').slice(0, 12)
      const template = readFileSync('src/sw.template.js', 'utf8')
      writeFileSync(
        join(outDir, 'sw.js'),
        template.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(shell)),
      )
    },
  }
}

// Adds a Content-Security-Policy to the built page: scripts, fonts and images only from
// the site itself, and network calls only to the site and its own Amplify backend.
// Build only, because the dev server needs inline scripts for hot reload.
function contentSecurityPolicy(backendUrl: string | undefined): Plugin {
  let backend = ''
  try {
    backend = backendUrl ? ' ' + new URL(backendUrl).origin : ''
  } catch {
    // no backend configured: the app runs on the device only
  }
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${backend}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
  return {
    name: 'five-amps-csp',
    apply: 'build',
    transformIndexHtml() {
      return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }]
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // A deployment sets these two for the build. For a dev server started by hand
  // they come from .env.local (not committed).
  const env = { ...loadEnv(mode, process.cwd(), 'AMPLIFY_'), ...process.env }
  return {
    plugins: [react(), contentSecurityPolicy(env.AMPLIFY_BACKEND_URL), serviceWorker()],
    define: {
      'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(env.AMPLIFY_BACKEND_URL ?? ''),
      'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': JSON.stringify(env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? ''),
    },
    build: { target: 'es2022' },
    // In development the label reader (server/index.mjs) runs beside Vite: npm run dev:api
    server: {
      proxy: { '/api': 'http://127.0.0.1:8787' },
      // On Windows a watched folder cannot be renamed: keep the dev server out of the adapter's output.
      watch: { ignored: ['**/.amplify/**', '**/.amplify.staging-*/**'] },
    },
    test: { environment: 'node', include: ['src/**/*.test.ts', 'server/**/*.test.mjs'] },
  }
})
