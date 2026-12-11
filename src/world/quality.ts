// Mode kualitas grafis. "lite" dipakai otomatis kalau grafis HP gagal (konteks WebGL hilang /
// post-process tidak didukung), atau dipaksa dengan ?lite di URL. ?full mematikannya lagi.
const q = new URLSearchParams(location.search)
// kunci lama 'gift-lite' bisa terpasang keliru (kanvas dilepas saat film dikira GPU gagal): diabaikan
const KEY = 'gift-lite-2'
localStorage.removeItem('gift-lite')
if (q.has('full')) localStorage.removeItem(KEY)
export const TOUCH = matchMedia('(pointer: coarse)').matches
// tablet (iPad): layar sentuh besar, GPU jauh lebih kuat dari HP → detail yang terlihat di layar besar tetap penuh
export const TABLET = TOUCH && Math.min(screen.width, screen.height) >= 700
export const LITE = q.has('lite') || localStorage.getItem(KEY) === '1'

// grafis gagal: simpan mode ringan lalu muat ulang (sekali saja, supaya tidak berputar terus)
export function fallbackToLite(reason: string) {
  console.warn('[grafis] pindah ke mode ringan:', reason)
  if (LITE) return
  localStorage.setItem(KEY, '1')
  location.reload()
}
