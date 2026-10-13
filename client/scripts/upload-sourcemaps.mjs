// Runs after `vite build`: uploads hidden source maps to Rollbar so production stack traces are
// readable, then deletes every .map so they are never served publicly.
// Upload needs a post_server_item token in ROLLBAR_SERVER_TOKEN (set on Vercel production only).
import { readdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import pkg from '../package.json' with { type: 'json' }

// ponytail: production origin hardcoded; old domains redirect here, previews have no token.
const ORIGIN = 'https://cantrus.vercel.app'
const assetsDir = join(import.meta.dirname, '..', 'dist', 'assets')
const token = process.env.ROLLBAR_SERVER_TOKEN
const maps = (await readdir(assetsDir)).filter((name) => name.endsWith('.js.map'))

if (token) {
  let failed = 0
  for (const name of maps) {
    const form = new FormData()
    form.set('access_token', token)
    // Must match code_version in src/lib/rollbar.ts; hashed filenames keep versions apart.
    form.set('version', pkg.version)
    form.set('minified_url', `${ORIGIN}/assets/${name.slice(0, -'.map'.length)}`)
    form.set('source_map', new Blob([await readFile(join(assetsDir, name))]), name)
    const res = await fetch('https://api.rollbar.com/api/1/sourcemap', { method: 'POST', body: form })
    if (!res.ok) {
      failed++
      console.warn(`[sourcemaps] ${name}: HTTP ${res.status} ${await res.text()}`)
    }
  }
  // A Rollbar hiccup must not block a deploy; unreadable stack traces are the only cost.
  console.log(`[sourcemaps] uploaded ${maps.length - failed}/${maps.length} to Rollbar`)
} else {
  console.log('[sourcemaps] ROLLBAR_SERVER_TOKEN unset, skipping upload')
}

await Promise.all(maps.map((name) => rm(join(assetsDir, name))))
