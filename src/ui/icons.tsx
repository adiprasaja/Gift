import type { CSSProperties, ReactNode } from 'react'

// Set ikon Desa Kecil: garis bulat 2.2px, sudut lembut, satu keluarga dengan UI kertas.
// Pakai <Icon name="heart" />. Warna ikut `currentColor`; isi (fill) memakai --icon-fill bila ada.

const P = {
  music: (
    <>
      <path d="M9 17.5V6.2l10-2.2v11.2" />
      <circle cx="6.6" cy="17.6" r="2.6" fill="currentColor" stroke="none" />
      <circle cx="16.6" cy="15.4" r="2.6" fill="currentColor" stroke="none" />
      <path d="M9 9.6l10-2.2" />
    </>
  ),
  musicOff: (
    <>
      <path d="M9 17.5V6.2l10-2.2v11.2" opacity=".45" />
      <circle cx="6.6" cy="17.6" r="2.6" fill="currentColor" stroke="none" opacity=".45" />
      <circle cx="16.6" cy="15.4" r="2.6" fill="currentColor" stroke="none" opacity=".45" />
      <path d="M3.5 3.5l17 17" stroke="var(--rose, #d64550)" strokeWidth="2.6" />
    </>
  ),
  pause: (
    <>
      <rect x="6.5" y="5" width="3.6" height="14" rx="1.6" fill="currentColor" stroke="none" />
      <rect x="13.9" y="5" width="3.6" height="14" rx="1.6" fill="currentColor" stroke="none" />
    </>
  ),
  play: <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />,
  journal: (
    <>
      <path d="M5 4.5h11.5a2 2 0 0 1 2 2v13H7a2 2 0 0 1-2-2z" />
      <path d="M5 17.5a2 2 0 0 1 2-2h11.5" />
      <path d="M9 8.5h6M9 11.5h4" />
    </>
  ),
  jump: (
    <>
      <path d="M12 16V5.5" />
      <path d="M7.5 10L12 5.5l4.5 4.5" />
      <path d="M5 19.5h14" opacity=".5" />
    </>
  ),
  heart: <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z" fill="var(--icon-fill, currentColor)" />,
  joystick: (
    <>
      <circle cx="12" cy="12" r="8" opacity=".45" />
      <circle cx="13.6" cy="10.4" r="3.4" fill="currentColor" stroke="none" />
    </>
  ),
  look: (
    <>
      <path d="M2.8 12s3.4-6 9.2-6 9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6z" />
      <circle cx="12" cy="12" r="2.8" fill="currentColor" stroke="none" />
    </>
  ),
  rotate: (
    <>
      <path d="M19 12a7 7 0 1 1-2.1-5" />
      <path d="M19 4.5v4h-4" />
    </>
  ),
  sparkle: <path d="M12 3.5c.6 4.4 2.1 5.9 6.5 6.5-4.4.6-5.9 2.1-6.5 6.5-.6-4.4-2.1-5.9-6.5-6.5 4.4-.6 5.9-2.1 6.5-6.5zM18.5 15.5c.3 1.9.9 2.5 2.8 2.8-1.9.3-2.5.9-2.8 2.8-.3-1.9-.9-2.5-2.8-2.8 1.9-.3 2.5-.9 2.8-2.8z" fill="currentColor" strokeWidth="1" />,
  arrow: (
    <>
      <path d="M5 12h13" />
      <path d="M13 7l5 5-5 5" />
    </>
  ),
  back: (
    <>
      <path d="M19 12H6" />
      <path d="M11 7l-5 5 5 5" />
    </>
  ),
  close: <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />,
  gear: (
    <>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 3.5v2.3M12 18.2v2.3M3.5 12h2.3M18.2 12h2.3M6 6l1.6 1.6M16.4 16.4L18 18M6 18l1.6-1.6M16.4 7.6L18 6" />
    </>
  ),
  home: (
    <>
      <path d="M4.5 11L12 4.5l7.5 6.5" />
      <path d="M6.5 9.5V19h11V9.5" />
      <path d="M10.3 19v-4.6h3.4V19" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8.5h3l1.6-2.4h6.8L17 8.5h3v10H4z" />
      <circle cx="12" cy="13.2" r="3.2" />
    </>
  ),
  film: (
    <>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <path d="M8 5v14M16 5v14M4 9.5h4M4 14.5h4M16 9.5h4M16 14.5h4" />
    </>
  ),
  reel: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
      <circle cx="12" cy="7.6" r="1.6" />
      <circle cx="12" cy="16.4" r="1.6" />
      <circle cx="7.6" cy="12" r="1.6" />
      <circle cx="16.4" cy="12" r="1.6" />
    </>
  ),
  letter: (
    <>
      <rect x="3.5" y="6" width="17" height="12.5" rx="2" />
      <path d="M4 7l8 6.2L20 7" />
    </>
  ),
  image: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2.2" />
      <circle cx="9" cy="10" r="1.8" />
      <path d="M4 17.5l5-4.5 3.5 3 3-2.5 4.5 4" />
    </>
  ),
  note: (
    <>
      <path d="M6 3.8h9.5l3.5 3.5v12.9H6z" />
      <path d="M15.5 3.8v3.5H19M9 11h7M9 14h7M9 17h4" />
    </>
  ),
  tape: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="8.5" cy="11.5" r="2" />
      <circle cx="15.5" cy="11.5" r="2" />
      <path d="M7 18l1.5-3h7l1.5 3" />
    </>
  ),
  door: (
    <>
      <path d="M6.5 20.5V4.5h11v16" />
      <path d="M4 20.5h16" />
      <circle cx="14.5" cy="12.5" r=".9" fill="currentColor" stroke="none" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="12" r="3.6" />
      <path d="M11.6 12H20M17 12v3M20 12v2.4" />
    </>
  ),
  star: <path d="M12 3.8l2.5 5.2 5.6.7-4.1 3.9 1 5.6-5-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.7z" fill="var(--icon-fill, none)" />,
  moon: <path d="M18.5 14.8A7.5 7.5 0 0 1 9.2 5.5a7.5 7.5 0 1 0 9.3 9.3z" fill="var(--icon-fill, none)" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="3.8" fill="var(--icon-fill, none)" />
      <path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6" />
    </>
  ),
  flower: (
    <>
      <circle cx="12" cy="5.6" r="2.4" />
      <circle cx="15.6" cy="8.4" r="2.4" />
      <circle cx="14.2" cy="12.6" r="2.4" />
      <circle cx="9.8" cy="12.6" r="2.4" />
      <circle cx="8.4" cy="8.4" r="2.4" />
      <circle cx="12" cy="9.6" r="1.5" fill="currentColor" stroke="none" />
      <path d="M12 15v5.5M12 18.5c1.6-.2 2.8-1 3.2-2.4" />
    </>
  ),
  wave: (
    <>
      <path d="M3 9.5c2-1.6 3.5-1.6 5.5 0s3.5 1.6 5.5 0 3.5-1.6 5.5 0" />
      <path d="M3 14.5c2-1.6 3.5-1.6 5.5 0s3.5 1.6 5.5 0 3.5-1.6 5.5 0" />
    </>
  ),
  mountain: (
    <>
      <path d="M3 19L9.5 8l4 6.2L15.5 11 21 19z" />
      <path d="M8 10.6l1.5 1.2 1.6-1.4" />
    </>
  ),
  windmill: (
    <>
      <path d="M10 20l1-8h2l1 8z" />
      <path d="M12 11L7 4.5M12 11l7.2-2.5M12 11l2 7M12 11L4.8 13" />
    </>
  ),
  cat: (
    <>
      <path d="M5.5 9.5L6 4.5l3.5 3a8 8 0 0 1 5 0l3.5-3 .5 5c.9 1.1 1.5 2.5 1.5 4 0 3.6-3.6 6-8 6s-8-2.4-8-6c0-1.5.6-2.9 1.5-4z" />
      <circle cx="9.3" cy="13" r=".9" fill="currentColor" stroke="none" />
      <circle cx="14.7" cy="13" r=".9" fill="currentColor" stroke="none" />
      <path d="M11 15.4l1 .8 1-.8" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  lock: (
    <>
      <rect x="5.5" y="10.5" width="13" height="9.5" rx="2.2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  refresh: (
    <>
      <path d="M19.5 12a7.5 7.5 0 0 1-13.6 4.4M4.5 12a7.5 7.5 0 0 1 13.6-4.4" />
      <path d="M18.5 3.8v4h-4M5.5 20.2v-4h4" />
    </>
  ),
  map: (
    <>
      <path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z" />
      <path d="M9 4.5v13M15 6.5v13" />
    </>
  ),
  cloud: <path d="M7.2 18.5a4.2 4.2 0 0 1-.5-8.4 5.6 5.6 0 0 1 10.8 1 3.8 3.8 0 0 1-.3 7.4z" />,
  download: (
    <>
      <path d="M12 4v10.5M7.5 10.5l4.5 4.3 4.5-4.3" />
      <path d="M4.5 16v3.5h15V16" />
    </>
  ),
  upload: (
    <>
      <path d="M12 15V4.5M7.5 8.7L12 4.4l4.5 4.3" />
      <path d="M4.5 16v3.5h15V16" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <path d="M15.5 5.5a1.5 1.5 0 0 0-1.5-1H6A1.5 1.5 0 0 0 4.5 6v8a1.5 1.5 0 0 0 1 1.5" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  gift: (
    <>
      <rect x="4" y="9" width="16" height="11" rx="1.6" />
      <path d="M3 9h18M12 9v11M12 9c-1.5-3.5-5.5-4-5.5-1.6S12 9 12 9zM12 9c1.5-3.5 5.5-4 5.5-1.6S12 9 12 9z" />
    </>
  ),
  bread: (
    <>
      <path d="M4 14.5c0-4 3.6-7 8-7s8 3 8 7v3H4z" />
      <path d="M9 10.5l1.2 3M13 9.8l1 3.2M16.5 11l.6 2.6" />
    </>
  ),
  shell: (
    <>
      <path d="M12 19.5c-5 0-8-3-8-7 0-4.4 3.6-8 8-8s8 3.6 8 8c0 4-3 7-8 7z" />
      <path d="M12 19.5V5M12 19.5L6.5 8M12 19.5l5.5-11.5M12 19.5L4.5 12.5M12 19.5l7.5-7" />
    </>
  ),
  bag: (
    <>
      <path d="M5 8.5h14l-1 11H6z" />
      <path d="M8.8 8.5V7.2a3.2 3.2 0 0 1 6.4 0v1.3" />
      <path d="M9.5 13.5l1.8 1.8 3.4-3.4" />
    </>
  ),
  cake: (
    <>
      <path d="M4.5 19.5v-6a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v6z" />
      <path d="M4.5 15.2c1.3 1.3 2.5 1.3 3.8 0s2.5-1.3 3.7 0 2.5 1.3 3.8 0 2.5-1.3 3.7 0" />
      <path d="M12 11.5V8M12 5.4v-.9" />
    </>
  ),
  flame: <path d="M12 20.5c-3.8 0-6.3-2.5-6.3-5.9 0-4.2 4-5.6 4.2-10.6 3.4 1.6 4.6 4.3 4.4 6.6 1-.3 1.6-1 1.9-2 1.4 1.5 2.1 3.6 2.1 5.7 0 3.7-2.5 6.2-6.3 6.2z" fill="var(--icon-fill, none)" />,
  fish: (
    <>
      <path d="M3.5 12c2.6-3.6 6-5 9.5-5 3.6 0 6 2.4 7.5 5-1.5 2.6-3.9 5-7.5 5-3.5 0-6.9-1.4-9.5-5z" />
      <path d="M3.5 12L2 8.5M3.5 12L2 15.5" />
      <circle cx="16" cy="11" r=".9" fill="currentColor" stroke="none" />
    </>
  ),
  chat: (
    <>
      <path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17H11l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z" />
      <path d="M8 10h8M8 13h5" />
    </>
  ),
  hand: (
    <>
      <path d="M9 11.5V5.2a1.5 1.5 0 0 1 3 0v5.3M12 10V4.2a1.5 1.5 0 0 1 3 0V11M15 10.5V6a1.5 1.5 0 0 1 3 0v7.5c0 4-2.5 6.5-6 6.5-2.6 0-4.2-1.2-5.6-3.4L4.5 13.6a1.5 1.5 0 0 1 2.5-1.6L9 14.5" />
    </>
  ),
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof P

// glyph lama (teks) → ikon: banner, kartu bab, dll. masih menyimpan glyph di data
const GLYPH: Record<string, IconName> = {
  '✿': 'flower',
  '❀': 'flower',
  '≋': 'wave',
  '△': 'mountain',
  '✲': 'windmill',
  '☾': 'moon',
  '☀': 'sun',
  '♥': 'heart',
  '❤': 'heart',
  '✦': 'sparkle',
  '★': 'star',
  '✉': 'letter',
  '🎞': 'film',
  '🎞️': 'film',
  '🔑': 'key',
  '🐱': 'cat',
  '🐈': 'cat',
  '🌸': 'flower',
  '💐': 'flower',
  '🎁': 'gift',
  '🍞': 'bread',
  '🥖': 'bread',
  '🐚': 'shell',
  '🐟': 'fish',
  '🎣': 'fish',
  '📷': 'camera',
  '🗺': 'map',
  '🗺️': 'map',
  '⤴': 'jump',
  '➜': 'arrow',
  '👀': 'look',
  '🕹️': 'joystick',
  '❚❚': 'pause',
}

export function Icon({ name, size = 22, stroke = 2.2, className, style, title }: { name: IconName; size?: number; stroke?: number; className?: string; style?: CSSProperties; title?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={'ico' + (className ? ' ' + className : '')}
      style={style}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title && <title>{title}</title>}
      {P[name]}
    </svg>
  )
}

/** tampilkan glyph lama sebagai ikon bila dikenali, kalau tidak sebagai teks */
export function Glyph({ g, size = 22 }: { g: string; size?: number }) {
  const n = GLYPH[g.trim()]
  return n ? <Icon name={n} size={size} /> : <>{g}</>
}
export const hasIcon = (g: string) => !!GLYPH[g.trim()]
