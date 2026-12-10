import { create } from 'zustand'

// Keadaan ruang nonton yang tidak perlu disimpan: sedang duduk, lampu meredup, hitung mundur.
// Sengaja tanpa three.js supaya bisa dipakai UI di bundle awal.
export type ShowStage = 'idle' | 'seated' | 'countdown'

export const useTheater = create<{ stage: ShowStage; at: number }>(() => ({ stage: 'idle', at: 0 }))

export const COUNTDOWN_MS = 4200

export function setShow(stage: ShowStage) {
  useTheater.setState({ stage, at: performance.now() })
}

// Lama prolog (detik). Dipakai kamera sinematik dan teks prolog supaya sinkron.
export const PROLOGUE_SECONDS = 24
export const usePrologue = create<{ t0: number }>(() => ({ t0: 0 }))

// Seberapa redup lampu ruangan sekarang (0 = terang, 1 = gelap). Diisi tiap frame oleh Stage.
export const dim = { v: 0 }

// Shot kamera sementara yang dipicu kejadian (dibaca world/director.ts).
export type ShotKind = 'reel' | 'chapter' | 'enter' | 'exit' | 'region' | 'look'
export const useShot = create<{ kind: ShotKind | null; t0: number; dur: number }>(() => ({ kind: null, t0: 0, dur: 0 }))
export function cue(kind: ShotKind, dur: number) {
  useShot.setState({ kind, t0: performance.now(), dur })
}

// Finale setelah surat: lampu padam → layar terangkat → kembang api → ucapan → kasus ditutup.
export type FinaleStep = 'off' | 'dim' | 'reveal' | 'show' | 'talk' | 'outro'
export const useFinale = create<{ step: FinaleStep; t0: number }>(() => ({ step: 'off', t0: 0 }))
export function finaleStep(step: FinaleStep) {
  useFinale.setState({ step, t0: performance.now() })
}

// Tombol layar (tanpa three.js): diproses Mover di Stage.
export const input = { jump: false }
