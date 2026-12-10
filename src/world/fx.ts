// Antrean efek kecil (hati beterbangan) — tanpa three.js supaya bisa dipanggil dari UI.
export const bursts: { x: number; y: number; z: number; t: number }[] = []
// salinan untuk kilau + cincin (Fx.tsx) — antrean terpisah karena Pickups menghabiskan `bursts`
export const sparks: { x: number; y: number; z: number }[] = []
export function burst(x: number, y: number, z: number) {
  bursts.push({ x, y, z, t: performance.now() })
  sparks.push({ x, y, z })
  if (sparks.length > 40) sparks.splice(0, sparks.length - 40)
}
/** hanya kilau (tanpa hati beterbangan), mis. mendarat / menyelesaikan sesuatu */
export function sparkle(x: number, y: number, z: number) {
  sparks.push({ x, y, z })
}

// gembok pintu Rumah Kita bergoyang saat dicoba sebelum kodenya lengkap (dibaca Village)
export const lockShake = { t: -99 }

// Guncangan kamera 3D (radian, meluruh sendiri). Dibaca Stage setelah kamera diarahkan.
export const camShake = { amp: 0 }
export function shake(amount: number) {
  const k = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.3 : 1
  camShake.amp = Math.max(camShake.amp, amount * k)
}
