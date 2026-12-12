// Hook pengujian di window (__gl, __nav, __game, ...): aktif di dev, atau di build `--mode hooks` (.env.hooks)
// untuk skrip ukur/screenshot pada build produksi. Build biasa: false → kodenya dibuang saat build.
export const HOOKS = import.meta.env.DEV || import.meta.env.VITE_HOOKS === '1'
