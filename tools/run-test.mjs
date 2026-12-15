// Menjalankan tes regresi tanpa browser: bundel tools/tests/<nama>.test.ts dengan esbuild (sudah ikut vite),
// pasang shim DOM kecil (localStorage, window, document), lalu jalankan di node.
//   node tools/run-test.mjs save      → Fase 1: migrasi + perbandingan simpanan + konflik cloud
//   node tools/run-test.mjs econ      → Fase 2: dompet kelopak + bot 30 hari 3 persona
//   node tools/run-test.mjs           → semua
import { build } from 'esbuild'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const names = process.argv[2] ? [process.argv[2]] : readdirSync(join(root, 'tools/tests')).filter((f) => f.endsWith('.test.ts')).map((f) => f.replace('.test.ts', ''))
const shim = readFileSync(join(root, 'tools/tests/shim.js'), 'utf8')
const outDir = join(root, 'node_modules/.tmp/tests')
mkdirSync(outDir, { recursive: true })

let failed = 0
for (const name of names) {
  const r = await build({
    entryPoints: [join(root, `tools/tests/${name}.test.ts`)],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    logLevel: 'error',
    resolveExtensions: ['.mjs', '.js', '.mts', '.ts', '.jsx', '.tsx', '.json'], // urutan vite (world/fx.ts vs Fx.tsx)
    jsx: 'automatic',
    banner: { js: shim },
    define: { 'import.meta.env': JSON.stringify({ DEV: false, PROD: true, VITE_HOOKS: '0', VITE_CLOUD_SAVE_URL: '', BASE_URL: '/' }) },
    loader: { '.png': 'empty', '.jpg': 'empty', '.webp': 'empty', '.svg': 'empty', '.css': 'empty', '.mp3': 'empty', '.ogg': 'empty', '.glb': 'empty', '.woff2': 'empty', '.mp4': 'empty' },
  })
  const file = join(outDir, `${name}.mjs`)
  writeFileSync(file, r.outputFiles[0].text)
  console.log(`\n=== tes ${name} ===`)
  const before = globalThis.__fails ?? 0
  await import(pathToFileURL(file).href)
  if ((globalThis.__fails ?? 0) > before) failed++
}
console.log(failed ? `\nGAGAL: ${failed} berkas tes` : '\nSEMUA TES LOLOS')
process.exit(failed ? 1 : 0)
