// Acak berbenih + tanggal lokal. Dipakai mekanik endless supaya hasilnya sama untuk hari yang sama.

export function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}
export type Rng = () => number
// mulberry32
export function rngOf(seed: string): Rng {
  let a = hash(seed)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const pickOf = <T>(a: readonly T[], r: Rng): T => a[Math.floor(r() * a.length)]
export function shuffled<T>(a: readonly T[], r: Rng): T[] {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

// Tanggal LOKAL (reset jam 00:00 di perangkat pemain), bentuk YYYY-MM-DD.
export function dayKey(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
// Jam harian game (lapak, misi, dompet). Bisa ditimpa bot tes (jam palsu) supaya "hari +1/+7/+30" bisa disimulasikan.
export const clock = { today: () => dayKey() }

// selisih hari kalender (b - a), kebal jam & pergantian zona waktu
export function dayDiff(a: string, b: string) {
  if (!a || !b) return Infinity
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000)
}
export function untilMidnight(now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  const m = Math.max(1, Math.ceil((next.getTime() - now.getTime()) / 60000))
  return m >= 60 ? `${Math.floor(m / 60)} jam ${m % 60} menit` : `${m} menit`
}
