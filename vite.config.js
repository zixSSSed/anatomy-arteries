import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const root = fileURLToPath(new URL('.', import.meta.url)), at = p => join(root, p)
const walk = d => readdirSync(d).flatMap(f => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
const hash = files => files.sort().reduce((h, f) => h.update(readFileSync(f)), createHash('sha1')).digest('hex').slice(0, 10)

/** Офлайн-кэш: страница берётся из сети, остальное из кэша. Имена файлов и ?v= меняются при каждом обновлении. */
function offline() {
  return {
    name: 'offline',
    closeBundle() {
      const files = walk(at('docs')).filter(f => !f.endsWith('sw.js')), v = hash(files)
      const first = files.map(f => relative(at('docs'), f).replaceAll('\\', '/')).filter(f => /^assets\/.*(js|css)$|(cyrillic|latin)-(wght|400).*woff2$|webmanifest$|svg$/.test(f) && !/-ext-/.test(f))
      writeFileSync(at('docs/sw.js'), `const C='arteries-${v}',F=${JSON.stringify(['./', ...first])}
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('arteries-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return
if(r.mode==='navigate'){e.respondWith(fetch(r).then(s=>{const c=s.clone();if(s.ok)caches.open(C).then(k=>k.put('./',c));return s}).catch(()=>caches.match('./')));return}
e.respondWith(caches.match(r).then(m=>m||fetch(r).then(s=>{if(s.ok&&s.type==='basic'){const c=s.clone();caches.open(C).then(k=>k.put(r,c))}return s})))})
`)
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), offline()],
  define: { __V__: JSON.stringify(hash([...walk(at('public/data')), ...walk(at('public/posters'))])) },
  build: { outDir: 'docs', emptyOutDir: true, chunkSizeWarningLimit: 900, rollupOptions: { output: { manualChunks: id => (id.includes('node_modules/three') ? 'three' : undefined) } } },
  server: { port: 5199, strictPort: true },
})
