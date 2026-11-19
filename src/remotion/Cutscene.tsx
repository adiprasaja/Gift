import { Player, type PlayerRef } from '@remotion/player'
import { useEffect, useRef, useState, type ComponentType } from 'react'
import { compositionSize, FPS } from './Scenes'

// Satu pemutar Remotion yang dipakai semua cutscene. Ketuk untuk lewati.
export default function Cutscene<P extends Record<string, unknown>>({
  component,
  frames,
  props,
  onEnd,
  skippable = true,
}: {
  component: ComponentType<P>
  frames: number
  props: P
  onEnd: () => void
  skippable?: boolean
}) {
  const ref = useRef<PlayerRef>(null)
  const done = useRef(false)
  const [size] = useState(compositionSize)
  const end = () => {
    if (done.current) return
    done.current = true
    ref.current?.pause()
    ref.current?.seekTo(frames - 1)
    onEnd()
  }
  useEffect(() => {
    const p = ref.current
    if (!p) return
    p.addEventListener('ended', end)
    p.play()
    return () => p.removeEventListener('ended', end)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="cutscene" onClick={() => skippable && end()}>
      <Player
        ref={ref}
        component={component as ComponentType<Record<string, unknown>>}
        inputProps={props}
        durationInFrames={frames}
        fps={FPS}
        {...size}
        autoPlay
        controls={false}
        clickToPlay={false}
        style={{ width: '100%', height: '100%', background: 'transparent' }}
      />
    </div>
  )
}
