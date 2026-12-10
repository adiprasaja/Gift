import { create } from 'zustand'

export const useToast = create<{ msg: string | null; key: number }>(() => ({ msg: null, key: 0 }))

let timer: ReturnType<typeof setTimeout> | undefined
// satu pesan sekaligus, tampil di tengah atas, hilang sendiri setelah 2 detik
let shownAt = 0
export function toast(msg: string, ms = 2000) {
  shownAt = performance.now()
  useToast.setState((s) => ({ msg, key: s.key + 1 }))
  clearTimeout(timer)
  timer = setTimeout(() => useToast.setState({ msg: null }), Math.min(ms, 2000))
}
// dipanggil saat pindah layar; pesan yang baru saja muncul (karena perpindahan itu) dibiarkan
export function clearToast() {
  if (performance.now() - shownAt < 400) return
  clearTimeout(timer)
  if (useToast.getState().msg) useToast.setState({ msg: null })
}
