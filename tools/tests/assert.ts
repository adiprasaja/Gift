// pembantu tes kecil: tidak berhenti di kegagalan pertama, supaya laporannya lengkap
const g = globalThis as unknown as { __fails?: number }
let n = 0
export function ok(cond: unknown, name: string, detail?: unknown) {
  n++
  if (cond) console.log(`  ok   ${name}`)
  else {
    g.__fails = (g.__fails ?? 0) + 1
    console.log(`  GAGAL ${name}${detail === undefined ? '' : ` → ${JSON.stringify(detail)}`}`)
  }
}
export const eq = (a: unknown, b: unknown, name: string) => ok(JSON.stringify(a) === JSON.stringify(b), name, { dapat: a, harus: b })
export const count = () => n
