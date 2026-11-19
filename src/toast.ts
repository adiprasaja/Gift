import { create } from 'zustand'

export const useToast = create<{ msg: string | null; key: number }>(() => ({ msg: null, key: 0 }))

let timer: ReturnType<typeof setTimeout> | undefined
export function toast(msg: string, ms = 2600) {
  useToast.setState((s) => ({ msg, key: s.key + 1 }))
  clearTimeout(timer)
  timer = setTimeout(() => useToast.setState({ msg: null }), ms)
}
