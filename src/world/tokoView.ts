import { create } from 'zustand'
import { HOOKS } from '../hooks'
import { closeShop, openShop, type Book } from '../shop'
import type { ShopId } from '../shopData'
import { useReady } from './ready'

// Masuk/keluar adegan toko (PLAN 1b): fade 0,3 dtk ke hitam → adegan toko dipasang & 12 look pelanggan dibangun
// (layar hitam) → shader dikompilasi (Post) → fade 0,3 dtk dari hitam. Total 0,6 dtk + waktu kompilasi.
// Modul kecil TANPA three.js: dipakai App (HUD), harian.ts (pintu toko di desa), dan Stage.

export type Fade = 'none' | 'out' | 'black' | 'in'
export const useToko = create<{ on: boolean; fade: Fade }>(() => ({ on: false, fade: 'none' }))
export const FADE_MS = 300
let busy = false

function afterReady(f: () => void) {
  let done = false
  const go = () => {
    if (done) return
    done = true
    un()
    clearTimeout(late)
    // satu frame lagi supaya gambar pertama adegan baru sudah di layar sebelum tirai dibuka
    requestAnimationFrame(() => requestAnimationFrame(f))
  }
  const un = useReady.subscribe((r) => r.ready && go())
  const late = setTimeout(go, 5000)
  if (useReady.getState().ready) go()
}

function swap(on: boolean, between: () => void) {
  if (busy) return
  busy = true
  useToko.setState({ fade: 'out' })
  setTimeout(() => {
    useToko.setState({ fade: 'black' })
    between()
    // adegan baru memasang Post → ready false → kompilasi → ready true
    useReady.setState({ ready: false })
    useToko.setState({ on })
    afterReady(() => {
      useToko.setState({ fade: 'in' })
      setTimeout(() => {
        useToko.setState({ fade: 'none' })
        busy = false
      }, FADE_MS)
    })
  }, FADE_MS)
}

/**
 * masuk toko (Toko Bunga dari lapak di taman, Toko Roti dari spot Pak Roti). `book` = langsung buka halaman buku toko
 * (mis. dari papan pesanan). Fade + build saat layar hitam sama untuk semua toko (adegan & look pelanggan sama).
 */
export function enterToko(book: Book = null, shop: ShopId = 'bunga') {
  if (useToko.getState().on) return
  swap(true, () => openShop(book, shop))
}
/** keluar ke desa (tombol istirahat). Pemain kembali berdiri di depan lapak; etalase & kemajuan tetap. */
export function exitToko() {
  if (!useToko.getState().on) return
  swap(false, () => closeShop())
}
/** tanpa tirai (fase berganti / dimuat ulang) */
export function dropToko() {
  busy = false
  closeShop()
  useToko.setState({ on: false, fade: 'none' })
}

// ---------------------------------------------------------------------------------------------- jangkar overlay
// Elemen HTML (pelanggan, slot etalase, ember…) didaftarkan di sini; adegan toko memproyeksikan titik 3D-nya ke layar
// tiap frame dan menulis transform langsung ke elemen (tanpa render ulang React per frame).
export const tags = new Map<string, HTMLElement>()
export const tagRef = (id: string) => (el: HTMLElement | null) => {
  if (el) tags.set(id, el)
  else if (tags.get(id)) tags.delete(id)
}

if (HOOKS && !('__toko' in window)) Object.assign(window, { __toko: { useToko, enterToko, exitToko, tags } })
