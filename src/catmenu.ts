import { create } from 'zustand'

// Menu interaksi kucing (DOM) ↔ perilaku kucing (3D). Disimpan terpisah supaya UI tidak
// perlu memuat modul three.js.
export type CatId = 'choco' | 'cotton'
export type CatAct = 'pet' | 'treat' | 'play' | 'jump' | 'roll' | 'salmon' // salmon (Fase 5b) = senang saja, tanpa bond
interface CatMenu {
  cat: CatId | null
  cmd: { cat: CatId; act: CatAct; t: number } | null
  busy: boolean // kucing sedang main / makan
}
export const useCatMenu = create<CatMenu>(() => ({ cat: null, cmd: null, busy: false }))
export const openCatMenu = (cat: CatId) => useCatMenu.setState({ cat })
export const closeCatMenu = () => useCatMenu.setState({ cat: null })
export const catDo = (cat: CatId, act: CatAct) => useCatMenu.setState({ cmd: { cat, act, t: performance.now() } })
