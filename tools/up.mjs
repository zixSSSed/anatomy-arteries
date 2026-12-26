// Связи «от чего отходит» и список скрытых мышц для скриптов подготовки. node up.mjs <proc_dir>
import fs from 'node:fs'
import { ARTERIES } from '../src/data/arteries.js'
import { SCHEMES } from '../src/data/schemes.js'
const up = {}; for (const [k, a] of Object.entries(ARTERIES)) up[k] = [a.up, a.upL, a.alt].filter(Boolean)
fs.writeFileSync(process.argv[2] + '/up.json', JSON.stringify(up)); fs.writeFileSync(process.argv[2] + '/hidden.json', JSON.stringify([...new Set(SCHEMES.flatMap(s => s.hide || []))]))
