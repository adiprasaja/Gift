import { create } from 'zustand'

// Spanduk "benda didapat" ala game, muncul sebentar di tengah layar.
// Kalau beberapa muncul bersamaan (gulungan + stiker), antre satu per satu.
type Item = { title: string; sub: string; icon: string; kicker: string; key: number }
export const useBanner = create<{ item: Item | null }>(() => ({ item: null }))
const queue: Omit<Item, 'key'>[] = []
let busy = false

function next() {
  const it = queue.shift()
  if (!it) {
    busy = false
    useBanner.setState({ item: null })
    return
  }
  busy = true
  useBanner.setState({ item: { ...it, key: Date.now() } })
  setTimeout(next, 3200)
}

export function showBanner(title: string, sub: string, icon = '✦', kicker = 'didapat!') {
  queue.push({ title, sub, icon, kicker })
  if (!busy) next()
}
