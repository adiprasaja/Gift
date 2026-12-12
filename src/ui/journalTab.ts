import { create } from 'zustand'
import { useGame } from '../store'

// Halaman Jurnal yang sedang terbuka. HUD misi & nota pesanan membuka halamannya langsung.
export type JournalTab = 'cerita' | 'misi' | 'ikan' | 'pesanan' | 'koleksi' | 'hias' | 'album'
export const useJournalTab = create<{ tab: JournalTab }>(() => ({ tab: 'cerita' }))
export function openJournal(tab: JournalTab) {
  useJournalTab.setState({ tab })
  useGame.getState().show('journal')
}
