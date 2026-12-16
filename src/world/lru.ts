// Cache berhitung-referensi + LRU (GRILL K2 / T-d, PLAN R3). Dipakai skin tokoh (batch.ts `skins`), tekstur wajah
// (dollArt.ts `faceCache`), dan geometri gabungan sendi (Chibi.tsx `mergedCache`).
//
// - Entri yang MASIH dipakai (n > 0) tidak pernah dibuang.
// - Entri yang tidak dipakai lagi masuk antrean "menganggur"; yang paling lama menganggur dibuang (dispose) begitu
//   jumlah yang menganggur melebihi `idle`. Dipakai lagi sebelum dibuang = tidak perlu dibangun ulang.
// - Pin (gaun/tokoh cerita, pelanggan toko selama di toko) dihitung sebagai pemakai tambahan lewat holdLook()
//   di Chibi.tsx, jadi tidak pernah dibuang selama dipin.
// Tanpa three.js supaya bisa dites di node.

export class RefCache<V> {
  private m = new Map<string, { v: V; n: number }>()
  private idleMax: number
  private drop: (v: V) => void
  constructor(idleMax: number, drop: (v: V) => void) {
    this.idleMax = idleMax
    this.drop = drop
  }
  /** ambil (atau bangun) lalu catat satu pemakai. Wajib dipasangkan dengan release(key). */
  acquire(key: string, make: () => V): V {
    let e = this.m.get(key)
    if (e) this.m.delete(key) // urutan Map = urutan terakhir dipakai
    else e = { v: make(), n: 0 }
    e.n++
    this.m.set(key, e)
    return e.v
  }
  release(key: string) {
    const e = this.m.get(key)
    if (!e) return
    e.n = Math.max(0, e.n - 1)
    if (e.n === 0) {
      // baru menganggur: pindah ke ujung antrean (paling baru)
      this.m.delete(key)
      this.m.set(key, e)
    }
    this.trim()
  }
  private trim() {
    let idle = 0
    for (const e of this.m.values()) if (e.n === 0) idle++
    for (const [k, e] of this.m) {
      if (idle <= this.idleMax) break
      if (e.n > 0) continue
      this.m.delete(k)
      this.drop(e.v)
      idle--
    }
  }
  get size() {
    return this.m.size
  }
  get live() {
    let n = 0
    for (const e of this.m.values()) if (e.n > 0) n++
    return n
  }
  has(key: string) {
    return this.m.has(key)
  }
}
