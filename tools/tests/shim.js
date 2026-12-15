// shim DOM minimal untuk menjalankan modul game (tanpa three/React) di node
if (!globalThis.__shim) {
  globalThis.__shim = true
  const mem = () => {
    let m = new Map()
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), clear: () => (m = new Map()), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size } }
  }
  globalThis.window = globalThis
  globalThis.localStorage = mem()
  globalThis.sessionStorage = mem()
  globalThis.addEventListener = () => {}
  globalThis.removeEventListener = () => {}
  globalThis.location = { reload() { globalThis.__reloads = (globalThis.__reloads ?? 0) + 1 }, search: '', href: 'http://localhost/', hash: '' }
  globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {}, createElement: () => ({ getContext: () => null, style: {} }), body: { appendChild() {} }, documentElement: { style: {} } }
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  globalThis.requestAnimationFrame = (f) => setTimeout(f, 16)
}
