// Semua teks, hint, dan jawaban ada di sini, supaya Galih bisa revisi tanpa menyentuh kode game.
// Baris bertanda TODO(Galih) masih tebakan: ganti dengan fakta aslinya sebelum final.

export type EvidenceId = 'ticket' | 'prambanan' | 'cake' | 'route'

export interface Evidence {
  id: EvidenceId
  no: number
  title: string
  brief: string // muncul di atas puzzle
  digit: number
  solvedCaption: string // muncul di cutscene "bukti terpecahkan"
  hints: [string, string]
  wrong: string[] // reaksi lucu kalau salah, dipakai bergiliran
}

export const CODE = '2611'

export const TICKET = {
  show: 'CERITA ANEHKU',
  subtitle: 'RADITYA DIKA · STAND-UP COMEDY',
  date: 'SABTU · 11 APRIL 2026',
  venue: 'BANDUNG',
  admit: '2', // tiket untuk 2 orang = angka pertama kode
}

export const CIPHER = {
  shift: 6, // A -> G, kuncinya huruf terakhir di kue: "G"
  plain: 'MAKASIH UDAH DATANG BAWA KUE. ANGKA KETIGA: SATU', // TODO(Galih): boleh diganti, tetap akhiri dengan angkanya
}

export const EVIDENCE: Evidence[] = [
  {
    id: 'ticket',
    no: 1,
    title: 'Tiket yang Batal',
    brief: 'Tiket stand-up kita dulu robek-robek. Susun lagi, siapa tahu ada petunjuk di situ.',
    digit: 2,
    solvedCaption: 'tanggalnya bisa salah baca… tapi tiketnya dari awal buat kita berdua.',
    hints: [
      'Geser satu potongan ke tempat potongan lain buat tukar tempat (atau ketuk dua potongan).',
      'Potongan yang terbalik bisa diputar pakai tombol ↻. Judul acaranya ada di kiri atas.',
    ],
    wrong: ['hmm, kayaknya bukan di situ deh', 'tiketnya makin bingung', 'coba lagi, detektif'],
  },
  {
    id: 'prambanan',
    no: 2,
    title: 'Malam di Prambanan',
    brief: 'Malam itu langitnya penuh bintang. Sambungkan bintang-bintang yang berkedip jadi satu rasi.',
    digit: 6,
    solvedCaption: 'rasi bintangnya ternyata bentuk angka.',
    hints: [
      'Rasinya berbentuk sebuah angka. Geser jarimu dari bintang ke bintang; bintang redup bukan bagian dari rasi.',
      'Mulai dari bintang paling kanan atas, melengkung turun ke kiri, lalu berputar membentuk lingkaran di bawah.',
    ],
    wrong: ['bintang itu bukan pasangannya', 'langitnya geleng-geleng', 'hampir! coba bintang lain'],
  },
  {
    id: 'cake',
    no: 3,
    title: 'Kue "Joyeux Anniversaire G"',
    brief: 'Di balik kue ini ada pesan tersandi. Putar roda sandi sampai pesannya kebaca.',
    digit: 1,
    solvedCaption: 'pesannya kebaca. kuncinya dari kue yang kamu bawa.',
    hints: [
      'Kuncinya ada di huruf terakhir tulisan di kue.',
      'Putar roda sampai huruf A di lingkaran dalam sejajar huruf G di lingkaran luar.',
    ],
    wrong: [],
  },
  {
    id: 'route',
    no: 4,
    title: 'Rute Motor',
    brief: 'Jalan kita kepotong-potong. Putar ubin jalan sampai motornya bisa sampai tujuan.',
    digit: 1,
    solvedCaption: 'jalan sejauh apa pun, ujungnya tetap ke kamu.',
    hints: [
      'Ketuk ubin buat memutarnya. Jalan yang sudah nyambung dari start berwarna emas.',
      'Rutenya turun dulu di kiri, belok kanan, berkelok di tengah, lalu turun ke tujuan di kanan bawah.',
    ],
    wrong: [],
  },
]

export const TEXT = {
  startTap: 'ketuk segelnya',
  intro: ['hai adek kecil,', 'ada satu kasus', 'yang cuma bisa kamu pecahkan:', 'siapa orang paling\nberuntung di dunia?'],
  openCase: 'buka berkas',
  deskHint: 'ketuk bukti di meja untuk memeriksanya',
  boxLocked: 'kotaknya masih terkunci. kumpulkan 4 angka dulu.',
  boxReady: 'semua angka sudah ketemu. ketuk kotaknya.',
  lockHint: 'geser angka di gembok (atau pakai panah) sampai kodenya benar',
  conclusionStamp: 'KASUS DITUTUP',
  conclusion: ['hasil penyelidikan:', 'orang paling beruntung di dunia', 'adalah aku.', 'karena aku punya kamu,\nadek kecil.'],
  toFilm: 'lihat buktinya',
  welcomeBack: 'hai lagi, adek kecil',
  watchAgain: 'tonton lagi',
  playAgain: 'main lagi dari awal',
  closing: 'selamat ulang tahun, adek kecil.\ndari aku, yang paling beruntung.',
  toArchive: 'buka arsip kasusnya',
  archive: {
    title: 'Orang Paling Beruntung',
    codeNote: 'kode gemboknya dari tadi tanggal lahirmu.',
    lastLabel: 'BUKTI TERAKHIR',
    lastCaption: 'alasan kenapa aku yang paling beruntung.',
  },
}

export const FILM_URL: string = import.meta.env.VITE_FILM_URL ?? '/film.mp4'
