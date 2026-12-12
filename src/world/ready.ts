import { create } from 'zustand'

/** dunia sudah siap digambar (shader adegan ini selesai dikompilasi); layar muat & tirai adegan menunggu ini */
export const useReady = create<{ ready: boolean }>(() => ({ ready: false }))
