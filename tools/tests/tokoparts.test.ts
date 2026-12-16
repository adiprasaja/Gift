// Regresi Fase 5a: "Cannot read properties of undefined (reading 'colors')" — roti sempat dibangun lewat jalur buket
// (menuOf('sobek') = undefined) sehingga Canvas R3F lepas (screenshot kosong, calls 0). Semua barang toko harus
// lewat itemParts (dispatch roti/buket) dan tiap menu kedua toko menghasilkan potongan berwarna tanpa melempar.
import { itemParts } from '../../src/world/Toko'
import type { Item } from '../../src/shop'
import { MENU, ROTI_MENU, SHELF_CAP } from '../../src/shopData'
import { count, ok } from './assert'

const tryParts = (b: Item) => {
  try {
    const p = itemParts(b)
    return p.length > 0 && p.every((q) => typeof q.c === 'string' && q.c.startsWith('#'))
  } catch {
    return false
  }
}
for (const m of ROTI_MENU) for (const fresh of [false, true]) ok(tryParts({ f: m.id, big: false, stars: 3, top: m.top, fresh } as Item), `roti ${m.id}${fresh ? ' ★' : ''} → potongan 3D tanpa error`)
for (const m of MENU) ok(tryParts({ f: m.id, big: m.id === 'meja', paper: 'krem', ribbon: 'emas', stars: 3, fresh: false } as Item), `buket ${m.id} → potongan 3D tanpa error`)
// etalase terburuk Toko Roti (sama dengan perf.ts tokoWorst('roti')): 8 roti bertabur, separuh segar
const shelf = Array.from({ length: SHELF_CAP }, (_, i) => ({ f: ROTI_MENU[i % ROTI_MENU.length].id, big: false, stars: 3, top: ROTI_MENU[i % ROTI_MENU.length].top, fresh: i % 2 === 0 }) as Item)
ok(shelf.every(tryParts), 'etalase roti penuh (8) dibangun tanpa error')

console.log(`   (${count()} asersi di berkas ini & sebelumnya)`)
