import { AbsoluteFill, Easing, interpolate, random, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import type { CSSProperties } from 'react'

export const FPS = 30
// Setinggi layar HP, supaya latar cutscene menutup seluruh layar dan tidak meninggalkan garis di atas dan bawah.
export const compositionSize = () => ({
  compositionWidth: 1080,
  compositionHeight: Math.max(1920, Math.round((1080 * innerHeight) / innerWidth)),
})

const GOLD = '#f0cf7d'
const CREAM = '#f3e6cc'
const hand: CSSProperties = { fontFamily: 'Caveat, cursive', fontWeight: 700, color: GOLD }
const serif: CSSProperties = { fontFamily: '"Cormorant Garamond", serif', color: CREAM }

// Tulisan muncul dari kiri ke kanan seperti ditulis pena.
function Write({ from, dur, children, style }: { from: number; dur: number; children: string; style: CSSProperties }) {
  const f = useCurrentFrame()
  const p = interpolate(f, [from, from + dur], [0, 100], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.inOut(Easing.quad),
  })
  return (
    <div
      style={{
        ...style,
        clipPath: `inset(-20% ${100 - p}% -20% -2%)`,
        textShadow: '0 0 30px rgba(240,190,90,.35)',
        whiteSpace: 'pre-line',
      }}
    >
      {children}
    </div>
  )
}

function Fade({ from, children, style }: { from: number; children: string; style: CSSProperties }) {
  const f = useCurrentFrame()
  const o = interpolate(f, [from, from + 20], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const y = interpolate(f, [from, from + 30], [24, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.out(Easing.cubic),
  })
  return <div style={{ ...style, opacity: o, transform: `translateY(${y}px)` }}>{children}</div>
}

function Dust({ n = 40, seed = 'd' }: { n?: number; seed?: string }) {
  const f = useCurrentFrame()
  const { height } = useVideoConfig()
  return (
    <AbsoluteFill>
      {Array.from({ length: n }, (_, i) => {
        const x = random(`${seed}x${i}`) * 1080
        const y0 = random(`${seed}y${i}`) * height
        const s = 2 + random(`${seed}s${i}`) * 5
        const sp = 0.3 + random(`${seed}v${i}`) * 0.9
        const y = (y0 - f * sp + height) % height
        const tw = 0.3 + 0.7 * Math.abs(Math.sin(f / 18 + i))
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: s,
              height: s,
              borderRadius: '50%',
              background: GOLD,
              opacity: tw * 0.55,
              boxShadow: `0 0 ${s * 3}px ${GOLD}`,
            }}
          />
        )
      })}
    </AbsoluteFill>
  )
}

const column: CSSProperties = {
  justifyContent: 'center',
  alignItems: 'center',
  flexDirection: 'column',
  gap: 36,
  padding: 90,
  textAlign: 'center',
}

export const INTRO_FRAMES = 300
export function Intro({ lines }: { lines: string[] }) {
  return (
    <AbsoluteFill style={{ background: 'radial-gradient(ellipse at 50% 45%, #2a1a0e 0%, #0b0705 70%)' }}>
      <Dust seed="intro" />
      <AbsoluteFill style={column}>
        <Write from={12} dur={50} style={{ ...hand, fontSize: 150 }}>
          {lines[0]}
        </Write>
        <Fade from={80} style={{ ...serif, fontSize: 70, fontStyle: 'italic' }}>
          {lines[1]}
        </Fade>
        <Fade from={110} style={{ ...serif, fontSize: 70, fontStyle: 'italic' }}>
          {lines[2]}
        </Fade>
        <Write from={165} dur={70} style={{ ...hand, fontSize: 104, lineHeight: 1.05 }}>
          {lines[3]}
        </Write>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

export const SOLVED_FRAMES = 150
export function Solved({ no, digit, title, caption }: { no: number; digit: number; title: string; caption: string }) {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const bg = interpolate(f, [0, 12, 135, 150], [0, 0.9, 0.9, 0], { extrapolateRight: 'clamp' })
  const out = interpolate(f, [132, 150], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  const stamp = spring({ frame: f - 8, fps, config: { damping: 11, stiffness: 140 } })
  const num = spring({ frame: f - 34, fps, config: { damping: 9 } })
  return (
    <AbsoluteFill style={{ background: `rgba(10,6,4,${bg})` }}>
      <AbsoluteFill style={{ ...column, opacity: out }}>
        <Fade from={2} style={{ ...serif, fontSize: 44, letterSpacing: 10 }}>
          {`BUKTI #${no} · ${title.toUpperCase()}`}
        </Fade>
        <div
          style={{
            ...serif,
            color: '#c8383c',
            border: '10px solid #c8383c',
            borderRadius: 18,
            padding: '10px 40px',
            fontSize: 76,
            fontWeight: 700,
            letterSpacing: 8,
            transform: `rotate(-8deg) scale(${interpolate(stamp, [0, 1], [2.4, 1])})`,
            opacity: stamp,
          }}
        >
          TERPECAHKAN
        </div>
        <div
          style={{
            ...serif,
            color: GOLD,
            fontSize: 440,
            lineHeight: 1,
            fontWeight: 600,
            transform: `scale(${num})`,
            textShadow: '0 0 60px rgba(240,190,90,.6)',
          }}
        >
          {digit}
        </div>
        <Write from={60} dur={45} style={{ ...hand, fontSize: 76, color: CREAM }}>
          {caption}
        </Write>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}

export const CONCLUSION_FRAMES = 390
export function Conclusion({ stamp, lines }: { stamp: string; lines: string[] }) {
  const f = useCurrentFrame()
  const { fps } = useVideoConfig()
  const bg = interpolate(f, [0, 30], [0, 0.95], { extrapolateRight: 'clamp' })
  const s = spring({ frame: f - 10, fps, config: { damping: 12, stiffness: 130 } })
  return (
    <AbsoluteFill style={{ background: `rgba(10,6,4,${bg})` }}>
      <Dust seed="end" n={60} />
      <AbsoluteFill style={column}>
        <div
          style={{
            ...serif,
            color: '#c8383c',
            border: '10px double #c8383c',
            padding: '8px 36px',
            fontSize: 70,
            fontWeight: 700,
            letterSpacing: 8,
            transform: `rotate(-6deg) scale(${interpolate(s, [0, 1], [2.2, 1])})`,
            opacity: s,
            marginBottom: 40,
          }}
        >
          {stamp}
        </div>
        <Fade from={60} style={{ ...serif, fontSize: 60, fontStyle: 'italic' }}>
          {lines[0]}
        </Fade>
        <Fade from={110} style={{ ...serif, fontSize: 66 }}>
          {lines[1]}
        </Fade>
        <Write from={170} dur={40} style={{ ...hand, fontSize: 170 }}>
          {lines[2]}
        </Write>
        <Write from={250} dur={70} style={{ ...hand, fontSize: 84, color: CREAM }}>
          {lines[3]}
        </Write>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}
