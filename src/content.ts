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
  photo: string // foto kenangan yang "terbuka" bersama angkanya
  memory: string // satu baris kenangan dari Galih. TODO(Galih): ganti dengan cerita aslinya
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
    brief: 'Tiket stand-up kita dulu robek jadi delapan. Susun lagi, lalu gosok noda di sobekannya. Ada angka tersembunyi di situ.',
    digit: 2,
    solvedCaption: 'tanggalnya bisa salah baca… tapi tiketnya dari awal buat kita berdua.',
    photo: '/img/us.webp',
    memory: 'Inget nggak, kita ketawa sampai sakit perut di baris kedua?',
    hints: [
      'Geser satu potongan ke tempat potongan lain buat tukar tempat (atau ketuk dua potongan). Setelah utuh, gosok kotak di sobekan kanan.',
      'Potongan yang terbalik bisa diputar pakai tombol ↻. Judul acaranya ada di kiri atas.',
    ],
    wrong: ['hmm, kayaknya bukan di situ deh', 'tiketnya makin bingung', 'coba lagi, pelan-pelan'],
  },
  {
    id: 'prambanan',
    no: 2,
    title: 'Malam di Prambanan',
    brief: 'Malam itu langitnya penuh bintang, tapi sekarang berkabut. Cari delapan bintang terang pakai teropong, lalu sambungkan jadi satu rasi.',
    digit: 6,
    solvedCaption: 'rasi bintangnya ternyata bentuk angka.',
    photo: '/img/prambanan.webp',
    memory: 'Malam itu langitnya cerah banget, kayak sengaja dibikin buat kita.',
    hints: [
      'Geser teropong pelan-pelan ke seluruh langit sampai delapan bintang ketemu. Rasinya berbentuk sebuah angka; bintang redup bukan bagian dari rasi.',
      'Mulai dari bintang paling kanan atas, melengkung turun ke kiri, lalu berputar membentuk lingkaran di bawah.',
    ],
    wrong: ['bintang itu bukan pasangannya', 'langitnya geleng-geleng', 'hampir! coba bintang lain'],
  },
  {
    id: 'cake',
    no: 3,
    title: 'Kue "Joyeux Anniversaire G"',
    brief: 'Di balik kue ini ada pesan tersandi. Temukan huruf kuncinya di tulisan kue, lalu putar roda sandi sampai pesannya kebaca.',
    digit: 1,
    solvedCaption: 'pesannya kebaca. kuncinya dari kue yang kamu bawa.',
    photo: '/img/cake.webp',
    memory: 'Kamu bawa kue itu sendiri, padahal aku yang harusnya kasih kejutan.',
    hints: [
      'Kuncinya huruf yang berdiri sendiri, di paling akhir tulisan kue.',
      'Putar roda sampai huruf A di lingkaran dalam sejajar huruf G di lingkaran luar.',
    ],
    wrong: [],
  },
  {
    id: 'route',
    no: 4,
    title: 'Rute Motor',
    brief: 'Jalan kita kepotong-potong. Putar ubin sampai jalannya nyambung, lalu antar motornya sambil ambil hati di sepanjang jalan.',
    digit: 1,
    solvedCaption: 'jalan sejauh apa pun, ujungnya tetap ke kamu.',
    photo: '/img/ride.webp',
    memory: 'Boncengan keliling kota sambil nyanyi, salah lirik semua, hehe.',
    hints: [
      'Ketuk ubin buat memutarnya. Jalan yang sudah nyambung dari start berwarna emas.',
      'Rutenya turun dulu di kiri, belok kanan, berkelok di tengah, lalu turun ke tujuan di kanan bawah.',
    ],
    wrong: [],
  },
]

export const TEXT = {
  startTap: 'ketuk segelnya',
  intro: ['hai adek kecil,', 'selamat datang di desa kecil kita.', 'aku nunggu kamu di rumah,\ntapi pintunya aku kunci.', 'kodenya tersebar di\ntempat-tempat kenangan kita.'],
  openCase: 'masuk ke desa',
  worldHint: 'ketuk tanah untuk jalan, atau geser jarimu. cari tanda ✦ yang berkilau',
  doorLocked: (n: number) => `Terkunci — kumpulkan 4 angka kode dulu (${n}/4). cari tanda ✦ di sekitar desa, ya.`,
  doorReady: 'semua angka sudah ketemu. pergi ke pintu rumah!',
  lockHint: 'putar angka di gembok sampai kodenya benar',
  conclusionStamp: 'PETUALANGAN SELESAI',
  conclusion: ['dari semua yang kita lewati hari ini,', 'orang paling beruntung di dunia', 'adalah aku.', 'karena aku punya kamu,\nadek kecil.'],
  toFilm: 'lihat filmnya',
  welcomeBack: 'hai lagi, adek kecil',
  backInside: 'masuk ke rumah',
  watchAgain: 'tonton lagi',
  playAgain: 'main lagi dari awal',
  closing: 'selamat ulang tahun, adek kecil.\ndari aku, yang paling beruntung.',
  toArchive: 'buka album kenangannya',
  archive: {
    title: 'Orang Paling Beruntung',
    codeNote: 'kode gemboknya dari tadi tanggal lahirmu.',
    lastLabel: 'KENANGAN TERAKHIR',
    lastCaption: 'alasan kenapa aku yang paling beruntung.',
  },
  interior: {
    enter: 'akhirnya kamu sampai',
    readFirst: 'baca suratnya dulu, ya',
    wishFirst: 'tiup lilinnya dulu, ya',
    laptopReady: 'ada yang nyala di laptop…',
  },
}

// Nama-nama tempat di desa. Lokasi bukti mengikuti urutan EVIDENCE.
export const PLACES = {
  ticket: 'Panggung Komedi',
  prambanan: 'Bukit Candi',
  cake: 'Toko Kue',
  route: 'Parkiran Motor',
  house: 'Rumah Kita',
  florist: 'Bu Melati',
  oyen: 'Choco',
  mochi: 'Cotton',
  roti: 'Pak Roti',
  laut: 'Kakek Laut',
  kid: 'Dek Bintang',
  arcade: 'Mesin Arcade',
  photobooth: 'Photobooth',
} as const

// Penampilan dua karakter. TODO(Galih): sesuaikan rambut/baju.
export type HairStyle = 'long' | 'short' | 'hijab' | 'bun' | 'chef' | 'cap' | 'princess'
export type Accessory = 'ribbon' | 'tiara' | 'necklace' | 'apron' | 'bag' | 'beard' | 'glasses' | 'scarf' | 'collar' | 'cardigan'
  // Fase 5b lemari Putri (kepala, satu sekaligus): bando, jepit, mahkota bunga, topi jerami
  | 'headband' | 'clip' | 'flowercrown' | 'strawhat'
export interface Look {
  skin: string
  hair: string
  hairStyle: HairStyle
  top: string
  bottom: string
  shoes: string
  dress?: boolean
  acc?: Accessory[] // aksesori kecil yang membuat tiap tokoh mudah dikenali
  accent?: string // warna aksesori (pita, syal, tas)
  rig?: Rig // desain boneka (proporsi, wajah); default dipilih dari `dress`
  gown?: 'picnic' // Fase 5b: siluet Gaun Piknik (selutut) untuk Putri; kosong = gaun panjang cerita
  apron?: string // Fase 5b: warna celemek (bawaan = accent)
  item?: string // Fase 5b: warna aksesori kepala lemari (bando/jepit/kelopak mahkota/pita topi)
}
// Desain boneka bergaya film animasi (Chibi.tsx): semua bentuk dibuat prosedural, original.
export type Build = 'girl' | 'boy' | 'kid' | 'stout' | 'elder'
export interface Rig {
  height?: number // tinggi badan (m), default 1.32
  build?: Build // bentuk badan
  eyes?: number // pengali ukuran mata (default 1)
  brow?: 'soft' | 'bushy' // alis tipis (default) atau tebal
  blush?: number // 0..1 rona pipi (default 0.5)
  smiley?: boolean // mata senyum ^^ saat diam
  lashes?: boolean // bulu mata kecil
  beard?: 'mustache' | 'full' // kumis / jenggot putih lebat
  shorts?: boolean // celana pendek (betis kelihatan)
  hero?: boolean // tokoh utama (geometri lebih halus)
  princess?: boolean // tokoh utama: wajah cantik bermata besar, kulit berbayang lembut, gaun panjang
}
// Palet kalem ala film animasi: warna kain sedikit pudar, kulit hangat, rambut pekat.
export const LOOKS: Record<'her' | 'me' | 'melati' | 'roti' | 'laut' | 'bintang' | 'pos' | 'rimba' | 'sekar', Look> = {
  // Dunia harian Fase 1: Mbak Sekar, petani Bukit Kincir (warga baru, bukan tokoh cerita)
  sekar: { skin: '#e2b08a', hair: '#3a261c', hairStyle: 'long', top: '#e9a15a', bottom: '#7a8f5a', shoes: '#5a4232', acc: ['apron'], accent: '#f3e3c9', rig: { height: 1.36, build: 'girl', eyes: 0.95, blush: 0.55, smiley: true } },
  // Fase 4: Kak Rimba, penjaga mercusuar Pulau Cemara (warga baru, bukan tokoh cerita)
  rimba: { skin: '#dcae86', hair: '#4a3324', hairStyle: 'cap', top: '#5f8f6a', bottom: '#6b5a48', shoes: '#4a3a30', acc: ['scarf', 'bag'], accent: '#e9b949', rig: { height: 1.4, build: 'boy', eyes: 0.9, brow: 'soft', blush: 0.4, smiley: true } },
  pos: { skin: '#d9a47c', hair: '#3a2a20', hairStyle: 'short', top: '#c8664f', bottom: '#3f4560', shoes: '#3a2f2c', acc: ['bag'], accent: '#8a5a36', rig: { height: 1.42, build: 'boy', eyes: 0.85, brow: 'bushy', blush: 0.2 } },
  bintang: { skin: '#e3ae88', hair: '#2a1d17', hairStyle: 'short', top: '#f2b05a', bottom: '#4a78a0', shoes: '#d9574f', acc: ['scarf'], accent: '#5fa36f', rig: { height: 1.06, build: 'kid', eyes: 1.1, blush: 0.8, shorts: true } },
  roti: { skin: '#e9bd98', hair: '#5a3a28', hairStyle: 'chef', top: '#fbf5ea', bottom: '#b9825a', shoes: '#6b4a3a', acc: ['apron'], accent: '#f3e3c9', rig: { height: 1.44, build: 'stout', eyes: 0.85, brow: 'bushy', blush: 0.6, smiley: true, beard: 'mustache' } },
  laut: { skin: '#cf9b74', hair: '#e8e2d8', hairStyle: 'cap', top: '#8a6a4a', bottom: '#4c7397', shoes: '#3a3a44', acc: ['scarf'], accent: '#d9583f', rig: { height: 1.34, build: 'elder', eyes: 0.7, brow: 'bushy', blush: 0.3, beard: 'full' } },
  melati: { skin: '#f0c7a2', hair: '#9a948e', hairStyle: 'bun', top: '#86b07f', bottom: '#86b07f', shoes: '#6b4a3a', dress: true, acc: ['apron', 'glasses'], accent: '#f6efe0', rig: { height: 1.34, build: 'elder', eyes: 0.8, blush: 0.45, lashes: true } },
  her: { skin: '#ffe7ea', hair: '#7a4634', hairStyle: 'princess', top: '#fbd3df', bottom: '#f598ad', shoes: '#e9b949', dress: true, acc: ['tiara', 'necklace'], accent: '#f0c75e', rig: { height: 1.3, build: 'girl', eyes: 1.62, blush: 0.75, lashes: true, princess: true, hero: true } },
  me: { skin: '#e7bb95', hair: '#1f1814', hairStyle: 'short', top: '#6f93b8', bottom: '#2f3a4c', shoes: '#efe9df', accent: '#f3eee4', rig: { height: 1.42, build: 'boy', eyes: 0.95, blush: 0.3, hero: true } },
}

// TODO(Galih): ganti isi suratnya.
export const LETTER = {
  title: 'Akhirnya Kamu Sampai',
  greeting: 'Hai, adek kecil.',
  body: [
    'Kalau kamu baca ini, berarti kamu sudah keliling desa kecil yang aku bangun pelan-pelan buat kamu. Makasih sudah sabar nyari angkanya satu-satu.',
    'Tiket yang batal, malam di Prambanan, kue yang kamu bawa, dan jalan-jalan naik motor. Semuanya kelihatan kecil, tapi buat aku itu bukti paling penting.',
    'Hari ini hari kamu. Semoga tahun ini kamu lebih sering ketawa, lebih jarang capek, dan selalu ingat kalau ada aku yang bangga sama kamu.',
  ],
  sign: 'yang sayang kamu,\nGalih',
}

export const WISH = {
  title: 'Pejamkan mata. Buat satu harapan.',
  blowHint: 'tiup ke mic HP-mu, atau ketuk lilinnya',
  useMic: 'tiup pakai mic',
  tap: 'tiup lilin',
  done: 'harapanmu sudah terbang. semoga semuanya terkabul.',
}

// TODO(Galih): tambah foto ke public/img/ lalu daftarkan di sini.
export const ALBUM: { src: string; caption: string }[] = [
  { src: '/img/us.webp', caption: 'kita' },
  { src: '/img/prambanan.webp', caption: 'malam di Prambanan' },
  { src: '/img/cake.webp', caption: 'Joyeux Anniversaire G' },
  { src: '/img/ride.webp', caption: 'jalan-jalan naik motor' },
]

// Amplop rahasia yang tersembunyi di sudut-sudut desa (eksplorasi). TODO(Galih): ganti dengan isi hati aslinya.
export const SECRETS: { where: string; text: string }[] = [
  { where: 'di balik kincir angin', text: 'Kamu tahu nggak, aku sering muter lagu yang kamu suka diam-diam.' },
  { where: 'ujung barat pulau', text: 'Tempat paling jauh pun rasanya dekat kalau ujungnya ketemu kamu.' },
  { where: 'pojok pantai di bawah kelapa', text: 'Kapan-kapan kita ke pantai lagi, ya. Yang kemarin rasanya masih kurang lama.' },
  { where: 'pinggir timur taman bunga', text: 'Bunga apa pun kalah cantik. Iya, gombal. Tapi beneran.' },
  { where: 'belakang rumah kita', text: 'Rumah itu bukan bangunan. Rumah itu kamu.' },
  { where: 'hutan kecil di barat laut', text: 'Makasih udah sabar sama aku. Aku tahu kadang aku nyebelin.' },
]

// TODO(Galih): taruh lagu kalian di public/music/ lalu daftarkan di sini.
export const SONGS: { src: string; title: string; artist: string }[] = [
  { src: '/sfx/night.mp3', title: 'Malam di Desa', artist: 'suara latar' },
]

// TODO(Galih): ganti dengan hal-hal kecil tentang dia.
export const NOTES: { title: string; text: string; color: string }[] = [
  { title: 'hal yang aku suka', text: 'cara kamu ketawa sampai matanya hilang.', color: '#fff3a8' },
  { title: 'yang belum sempat aku bilang', text: 'makasih sudah datang bawa kue waktu itu.', color: '#ffd0dc' },
  { title: 'janji kecil', text: 'tahun ini kita ke Prambanan lagi, nonton bintang lagi.', color: '#c9f0d2' },
  { title: 'pengingat', text: 'jangan lupa makan, minum air, dan istirahat.', color: '#cfe4ff' },
]

export const ARCADE = {
  title: 'Tangkap Hati',
  goal: 40,
  seconds: 30,
  // TODO(Galih): ganti isi kuponnya.
  coupon: 'KUPON: satu kali traktir es krim, kapan pun kamu mau.',
}

export const PHOTOBOOTH = {
  title: 'Tiga jepret, satu kenangan.',
  footer: 'desa kecil kita',
}

export const FILM_URL: string = import.meta.env.VITE_FILM_URL ?? '/film.mp4'

// ---------------------------------------------------------------------------
// Cerita: bab, dialog, bunga, dan hati kecil yang tersembunyi.

export const CHAPTERS = [
  { id: 'ch1', n: 'Bab 1', title: 'Jejak Kenangan', sub: 'empat angka & tiga gulungan film' },
  { id: 'ch2', n: 'Bab 2', title: 'Si Tukang Tidur', sub: 'Cotton ketiduran di taman bunga' },
  { id: 'ch3', n: 'Bab 3', title: 'Bunga Pilihanmu', sub: 'jangan datang dengan tangan kosong' },
  { id: 'ch4', n: 'Bab 4', title: 'Malam Pemutaran', sub: 'satu film, satu penonton' },
  { id: 'ch5', n: 'Epilog', title: 'Satu Lilin', sub: 'satu harapan' },
] as const
export type ChapterId = (typeof CHAPTERS)[number]['id']

export type Speaker = 'melati' | 'oyen' | 'mochi' | 'me' | 'note' | 'secret' | 'tag' | 'roti' | 'laut' | 'bintang' | 'rimba' | 'sekar' | 'narrator'
export const SPEAKERS: Record<Speaker, { name: string; color: string }> = {
  melati: { name: 'Bu Melati', color: '#5c8f5b' },
  oyen: { name: 'Choco', color: '#e08a2e' },
  mochi: { name: 'Cotton', color: '#8a8fa3' },
  me: { name: 'Galih', color: '#3d5a80' }, // TODO(Galih): nama yang dipanggil
  note: { name: 'catatan di pintu', color: '#b9533f' },
  secret: { name: 'amplop rahasia', color: '#c2413f' },
  tag: { name: 'kertas di kalung Choco', color: '#b9533f' },
  roti: { name: 'Pak Roti', color: '#c9875a' },
  laut: { name: 'Kakek Laut', color: '#4f7fa8' },
  bintang: { name: 'Dek Bintang', color: '#e0703f' },
  rimba: { name: 'Kak Rimba', color: '#4f8a5f' },
  sekar: { name: 'Mbak Sekar', color: '#c9782f' },
  narrator: { name: '', color: '#6d5a7a' },
}
export type Line = [Speaker, string]

// Pembuka ala game: kamera terbang mengelilingi desa sambil teks ini muncul satu per satu.
export const PROLOGUE = [
  'Di tengah laut, ada sebuah desa kecil.',
  'Desa ini dibangun pelan-pelan,\ndari kenangan-kenangan kecil.',
  'Ada panggung, candi, toko kue,\ndan taman bunga di seberang jembatan.',
  'Malam ini, di rumah itu,\nada pemutaran film perdana.',
  'Penontonnya cuma satu.',
  'Kamu.',
]

export const TITLE = {
  name: 'Desa Kecil',
  tagline: 'sebuah petualangan untuk adek kecil',
  press: 'ketuk untuk mulai',
  giftTag: 'untuk adek kecil',
  giftHint: 'ketuk kadonya',
  cont: 'Lanjutkan',
  fresh: 'Mulai Petualangan',
  restart: 'Mulai dari awal',
  restartSure: 'Yakin? Ketuk lagi (stiker tetap aman)',
  watch: 'Tonton filmnya',
  archive: 'Arsip kenangan',
  credit: 'dibuat dengan sayang oleh Galih · 26.11',
}

export type FlowerId = 'mawar' | 'tulip' | 'matahari' | 'melati' | 'lavender'
export const FLOWERS: { id: FlowerId; name: string; color: string; center: string; meaning: string; reply: string }[] = [
  { id: 'mawar', name: 'Mawar', color: '#e63950', center: '#b51f3a', meaning: 'cinta yang berani', reply: 'Mawar merah, artinya cinta. Pilihan yang berani, persis kayak kamu.' },
  { id: 'tulip', name: 'Tulip', color: '#ff8fb1', center: '#e0527a', meaning: 'perhatian yang tulus', reply: 'Tulip pink, katanya artinya perhatian. Cocok, kamu memang yang paling perhatian.' },
  { id: 'matahari', name: 'Bunga Matahari', color: '#ffc93c', center: '#7a4a24', meaning: 'selalu menghadap cahaya', reply: 'Bunga matahari selalu menghadap cahaya. Kayak aku, yang selalu nyariin kamu.' },
  { id: 'melati', name: 'Melati', color: '#ffffff', center: '#ffe9a8', meaning: 'tulus dan sederhana', reply: 'Melati. Kecil, wangi, sederhana. Persis kamu.' },
  { id: 'lavender', name: 'Lavender', color: '#a78bfa', center: '#7c5fd6', meaning: 'tenang dan setia', reply: 'Lavender itu bikin tenang. Kayak kamu buat aku.' },
]
export const flowerOf = (id: FlowerId | null) => FLOWERS.find((f) => f.id === id) ?? null

// Kredit di akhir permainan. TODO(Galih): ganti/isi sesukamu
export const CREDITS: [string, string][] = [
  ['sutradara, penulis, tukang coding', 'Galih'],
  ['pemeran utama', 'kamu ♥'],
  ['kucing paling menggemaskan', 'Choco & Cotton'],
  ['toko bunga', 'Bu Melati'],
  ['kue ulang tahun', 'buatanmu sendiri'],
  ['penjaga laut', 'Kakek Laut & Si Emas'],
  ['dibuat untuk', 'adek kecil · 26.11'],
]

export const STORY = {
  chocoMeet: [
    ['narrator', 'Seekor kucing oren berlari menghampirimu.'],
    ['oyen', 'meong!'],
    ['narrator', 'Di kalungnya tergantung kertas kecil yang dilipat.'],
    ['tag', 'Hai adek kecil. Ini Choco, dia yang nemenin kamu hari ini.'],
    ['tag', 'Aku nunggu di rumah, tapi pintunya aku kunci. Kodenya ada di empat tempat kenangan kita.'],
    ['tag', 'Satu lagi… tadi pagi angin kencang, tiga gulungan film buat nanti malam terbang entah ke mana. Tanpa itu proyektornya nggak bisa muter. Tolong bantu cari, ya. — G'],
    ['narrator', 'Choco akan mengikutimu. Kalau dia mengeong, mungkin dia menemukan sesuatu. Buka jurnal kalau bingung harus ke mana.'],
  ] as Line[],
  floristFirst: [
    ['melati', 'Eh, kamu adek kecil, ya? Galih udah cerita banyak soal kamu.'],
    ['melati', 'Dia nitip pesanan di sini. Oh iya, tadi pagi kucing putihmu, Cotton, ikut Choco main ke taman.'],
    ['melati', 'Sekarang dia ketiduran pulas di pojok semak sambil meluk sesuatu. Dibangunin nggak mau, hihi.'],
    ['melati', 'Cotton cuma mau bangun kalau ada barang kesukaannya: bola benang, ikan kecil, sama bulu burung. Tadi kayaknya berserakan di taman.'],
    ['oyen', 'meong!'],
    ['melati', 'Tuh, Choco tahu tempatnya. Ikuti dia, ya.'],
  ] as Line[],
  floristWaiting: [['melati', 'Cotton masih tidur? Kumpulkan dulu bola benang, ikan kecil, sama bulu burungnya. Choco bisa bantu nyari.']] as Line[],
  toysAll: [
    ['narrator', 'Bola benang, ikan kecil, dan bulu burung sudah terkumpul.'],
    ['oyen', 'meong meong!'],
    ['narrator', 'Sekarang bangunkan Cotton di pojok semak.'],
  ] as Line[],
  cottonSleepy: (n: number): Line[] => [
    ['mochi', 'zzz… (Cotton tidur pulas, perutnya naik turun pelan)'],
    ['narrator', `Dielus pun dia cuma menggeliat sedikit. Kumpulkan barang kesukaannya dulu (${n}/3).`],
  ],
  floristThanks: [
    ['melati', 'Cotton udah bangun! Lihat, dia nempel terus sama kamu.'],
    ['mochi', 'meong~'],
    ['melati', 'Nah, soal pesanan Galih. Katanya kamu boleh pilih bunga sendiri.'],
    ['melati', 'Pesannya gini: "Bunga apa pun yang dia pilih, itu yang paling cantik."'],
  ] as Line[],
  floristTicket: [
    ['melati', 'Oh iya, satu lagi. Galih juga titip ini.'],
    ['narrator', 'Bu Melati memberimu tiket kecil: "PEMUTARAN PERDANA · 1 penonton · kursi: di sebelahku".'],
    ['melati', 'Rumahnya di seberang jembatan. Selamat ulang tahun, ya!'],
  ] as Line[],
  floristAgain: [['melati', 'Mau ganti bunga? Boleh, pilih lagi aja.']] as Line[],
  oyenPet: ['purrr…', 'meong!', '(Choco berguling, minta dielus lagi)', '(Choco menyundul tanganmu pelan)', '(Choco memejamkan mata, keenakan)'],
  oyenSniff: ['meong! (Choco menemukan sesuatu)', 'meong? (Choco mengendus-endus)', '(Choco duduk dan menatap sesuatu yang berkilau)'],
  mochiFound: [
    ['narrator', 'Kamu menaruh bola benang, ikan kecil, dan bulu burung di depan Cotton.'],
    ['narrator', 'Hidungnya bergerak-gerak… telinganya berdiri…'],
    ['mochi', '…meong?'],
    ['narrator', 'Cotton menggeliat panjang, lalu langsung menerkam bulunya.'],
    ['narrator', 'Eh… dari tadi dia tidur sambil memeluk sesuatu. Gulungan film!'],
    ['oyen', 'meong~'],
    ['narrator', 'Choco dan Cotton saling menyundul. Sekarang Cotton ikut menemanimu juga. Kabari Bu Melati, yuk.'],
  ] as Line[],
  mochiPet: ['meong~', '(Cotton menggosokkan kepalanya ke kakimu)', '(Cotton mendengkur pelan)', '(Cotton memukul-mukul gulungan benangnya)'],
  meGreet: (flower: string, reply: string, card?: string): Line[] => [
    ['me', 'Akhirnya kamu sampai! Selamat ulang tahun, adek kecil.'],
    ['me', 'Kamu bahkan nemuin ketiga gulungan filmnya. Tadi pagi aku sampai panik, hehe.'],
    ['me', `Eh, kamu bawa buket ${flower.toLowerCase()}? Kamu rangkai sendiri?`],
    ['me', reply],
    ...(card
      ? ([
          ['narrator', 'Galih menemukan kartu kecil terselip di antara bunganya.'],
          ['me', `"${card}" …Hehe. Kartunya aku simpan di dompet, ya.`],
        ] as Line[])
      : []),
    ['me', 'Aku taruh di vas, ya.'],
    ['me', 'Selamat datang di pemutaran perdana. Filmnya aku bikin sendiri, khusus buat kamu.'],
    ['me', 'Kursinya cuma dua: buat kamu, dan buat aku. Yuk, duduk di sofa.'],
  ],
  afterFilm: (baked: boolean): Line[] => [
    ['me', 'Gimana filmnya? …Jangan nangis dong, nanti aku ikut.'],
    ['me', 'Eh, masih ada satu lagi. Tutup matamu sebentar.'],
    ['narrator', 'Galih membuka tudung di meja kecil. Ada kue dengan lilin yang menyala.'],
    ...(baked
      ? ([
          ['narrator', 'Tunggu… itu kue yang kamu masak sendiri di dapur Pak Roti!'],
          ['me', 'Hehe, iya. Pemesan rahasianya aku. Aku tahu kamu paling suka masak, jadi kuenya harus buatanmu.'],
          ['me', 'Kata Pak Roti, yang menghias jago banget. Aku setuju.'],
        ] as Line[])
      : []),
    ['me', 'Bikin harapan dulu, baru tiup lilinnya.'],
  ],
  afterWish: [
    ['me', 'Semoga semua yang kamu minta tadi dikabulkan.'],
    ['me', 'Ada satu surat lagi di meja. Bacanya pelan-pelan, ya.'],
  ] as Line[],
  // finale: lampu padam setelah surat ditutup. TODO(Galih): sesuaikan kata-katanya
  finaleDark: [
    ['narrator', 'Klik. Tiba-tiba semua lampu padam.'],
    ['me', 'Eh, jangan takut. Itu aku yang matiin, hehe.'],
    ['me', 'Masih ada satu kejutan terakhir. Sini, berdiri di sampingku.'],
    ['me', 'Siap? Lihat ke layar.'],
  ] as Line[],
  finaleWish: [
    ['me', 'Selamat ulang tahun, adek kecil.'],
    ['me', 'Makasih udah mau ikut petualangan kecil ini. Dari nyari angka, bangunin Cotton, sampai nonton film kita.'],
    ['me', 'Semua yang ada di desa ini aku bikin buat kamu. Tapi hadiah paling besarnya tetap kamu sendiri.'],
    ['me', 'Tahun ini, dan tahun-tahun berikutnya, aku mau terus bikin kamu senyum kayak sekarang.'],
    ['narrator', 'Satu kembang api terakhir naik tinggi… lalu mekar jadi hati.'],
  ] as Line[],
  // pesan suara Galih saat hari berganti (lihat world/daytime.ts). TODO(Galih)
  duskCall: [
    ['narrator', 'HP-mu bergetar. Ada pesan suara dari Galih.'],
    ['me', 'Udah sore, lho! Filmnya diputar pas malam, ya.'],
    ['me', 'Pelan-pelan aja nyarinya. Aku tunggu, nggak ke mana-mana.'],
  ] as Line[],
  nightCall: [
    ['narrator', 'Lampu-lampu desa mulai menyala satu per satu.'],
    ['me', 'Malamnya udah datang. Semuanya siap, tinggal kamu.'],
  ] as Line[],
  // side quest "Antar Pesanan"
  errandStart: [
    ['roti', 'Eh, sebelum pergi, boleh minta tolong?'],
    ['roti', 'Ini roti hangat buat Kakek Laut di Pantai Selatan. Lewat gerbang desa, terus ikuti jembatan panjang. Dia suka lupa makan kalau lagi mancing.'],
    ['narrator', 'Kamu membawa roti hangat. (ada di Jurnal kalau lupa)'],
  ] as Line[],
  errandLaut: [
    ['laut', 'Roti dari Pak Roti? Wah, masih hangat! Terima kasih, Nak.'],
    ['laut', 'Kakek punya kerang cantik dari dasar laut. Tolong kasih ke Bu Melati, ya. Dia suka hiasan begini.'],
    ['narrator', 'Kamu membawa kerang cantik.'],
  ] as Line[],
  errandMelati: [
    ['melati', 'Kerang dari Kakek Laut? Cantiknya… ini bakal jadi hiasan meja kasir.'],
    ['melati', 'Sebagai gantinya, ini pita satin terbaik di tokoku. Buat buketmu, biar makin cantik.'],
    ['narrator', 'Kamu dapat pita satin emas untuk buketmu (bisa dipilih di Toko Bunga). Choco & Cotton juga dapat camilan.'],
  ] as Line[],
  afterLetter: [
    ['me', 'Laptopku boleh kamu buka. Ada album, lagu, dan catatan kecil buat kamu.'],
    ['me', 'Kalau mau nonton lagi, tinggal duduk di sofa.'],
  ] as Line[],
  rotiFirst: [
    ['roti', 'Wah, tamu spesial! Kamu yang mau nonton di rumah Galih malam ini, kan?'],
    ['roti', 'Tadi pagi angin kencang. Ada gulungan film nyangkut di jendela, terus jatuh ke kotak adonanku!'],
    ['roti', 'Masalahnya, ada pesanan kue ulang tahun yang harus jadi sore ini. Aku nggak sempat bongkar kotaknya.'],
    ['roti', 'Gimana kalau kamu yang masak kuenya? Dari nol: timbang bahan, kocok, panggang, susun lapisannya, terus hias.'],
    ['roti', 'Pemesannya bilang: "hias secantik mungkin, jangan lupa lilinnya." Siapa pemesannya? Hmm… rahasia, hehe.'],
  ] as Line[],
  rotiAgain: [['roti', 'Dapurnya masih hangat. Lanjut masak kue pesanan rahasianya?']] as Line[],
  rotiDone: (stars: number): Line[] => [
    ['roti', stars >= 3 ? 'Wah… ini kue paling cantik yang pernah keluar dari dapurku!' : stars === 2 ? 'Harum banget! Pemesannya pasti senang.' : 'Hehe, bentuknya unik. Yang penting dibuat dengan sayang.'],
    ['narrator', 'Sambil kuenya didinginkan, Pak Roti membongkar kotak adonan, lalu mengangkat sesuatu yang berkilau.'],
    ['roti', 'Nah, ketemu! Agak wangi vanila, tapi masih utuh.'],
    ['roti', 'Kuenya biar aku antar ke pemesannya. Kamu lanjut cari gulungan yang lain, ya!'],
    ['roti', 'Oh iya, buku resepku sekarang terbuka buat kamu. Mampir kapan saja kalau mau masak pancake atau cookies.'],
  ],
  rotiFree: [['roti', 'Mau masak lagi? Pilih resepnya, dapurnya punyamu.']] as Line[],
  rotiServed: (stars: number) =>
    stars >= 3 ? 'Pak Roti: sempurna! langsung habis diserbu pelanggan' : stars === 2 ? 'Pak Roti: enak! pelanggannya minta nambah' : 'Pak Roti: hehe, Choco yang paling semangat makan',
  rotiAfter: ['Kuenya laris berkat kamu!', 'Mampir lagi, ada roti hangat.', 'Selamat ulang tahun, ya!'],
  lautFirst: [
    ['laut', 'Hm? Oh, kamu yang dicari-cari Galih dari pagi, ya?'],
    ['laut', 'Tadi ada benda bulat hitam terbang dari bukit… plung! Jatuh ke laut.'],
    ['laut', 'Terus kakek lihat kilauan emas menyambarnya. Itu Si Emas, ikan paling tua dan paling cerdik di laut ini.'],
    ['laut', 'Gulungannya nyangkut di siripnya. Si Emas cuma mau umpan udang spesial, dan dia berenang jauh di tengah.'],
    ['laut', 'Pemanasan dulu: tangkap dua ikan. Nanti kakek kasih umpan udangnya.'],
  ] as Line[],
  lautAgain: [['laut', 'Mau coba lagi? Si Emas masih berenang di tengah sana.']] as Line[],
  lautDone: [
    ['laut', 'Hoho! Si Emas! Sudah tiga puluh tahun kakek nggak lihat dia sedekat ini.'],
    ['narrator', 'Kakek melepas gulungan film dari sirip Si Emas pelan-pelan.'],
    ['laut', 'Untung kalengnya rapat, nggak kemasukan air. Bawa ke Galih, ya.'],
    ['narrator', 'Si Emas dilepas lagi ke laut. Dia berputar sekali, seperti bilang terima kasih.'],
    ['laut', 'Kalau mau mancing lagi, datang saja. Isi buku ikanmu sampai penuh!'],
  ] as Line[],
  lautFree: [['laut', 'Mau mancing lagi? Laut lagi tenang. Siapa tahu dapat ikan baru buat bukumu.']] as Line[],
  // Dek Bintang, anak pantai yang main layang-layang (petunjuk kecil + suasana)
  kidFirst: [
    ['bintang', 'Halo, Kak! Lihat layanganku, tinggi banget kan?'],
    ['bintang', 'Kakak tamunya Kak Galih, ya? Kakek Laut ada di dermaga ujung sana, lagi mancing terus dari pagi.'],
    ['bintang', 'Oh iya, tadi aku lihat sesuatu yang berkilau warna pink di ujung pantai. Mungkin punya Kakak?'],
  ] as Line[],
  // TODO(Galih): baris saat mengambil popcorn di ruang nonton
  // ── Tantangan aksi (pengganti panel puzzle). TODO(Galih): boleh disesuaikan kalimatnya ──
  chTicket: [
    ['narrator', 'Wuuush! Angin kencang bertiup dari laut…'],
    ['me', 'Yaah, tiket stand-up kita terbang semua! Ada enam sobekan.'],
    ['me', 'Kejar, ya! Yang melayang tinggi, lompat aja (tombol ⤴).'],
  ] as Line[],
  chTicketDone: [['me', 'Lengkap! Tinggal gosok noda di sobekannya, ada angka tersembunyi di situ.']] as Line[],
  chFirefly: [
    ['narrator', 'Begitu kamu menyentuh teropong, langit tiba-tiba gelap…'],
    ['me', 'Inget malam di Prambanan? Ada kunang-kunang di sekitar bukit.'],
    ['me', 'Tangkap delapan ekor. Mereka mau bikin sesuatu di langit buat kamu.'],
  ] as Line[],
  chFireflyDone: [['me', 'Lihat ke atas! Kunang-kunangnya membentuk angka… enam.']] as Line[],
  chBalloon: [
    ['roti', 'Aduh, Nak! Balon huruf hiasan kue pesanan Galih lepas semua!'],
    ['roti', 'Ada empat, nyangkut di sekitar desa. Talinya tinggi, harus dilompatin.'],
    ['roti', 'Tolong ambilkan, ya. Kata Galih hurufnya penting.'],
  ] as Line[],
  chBalloonDone: [
    ['roti', 'Semua kembali! Coba kita urutkan… S… A… T… U.'],
    ['roti', 'SATU! Galih titip pesan: itu angka ketiga kodenya.'],
  ] as Line[],
  chRide: [
    ['me', 'Motornya udah aku panasin. Inget kita boncengan keliling kota?'],
    ['me', 'Lewati delapan gerbang hati sebelum waktunya habis. Gerbang berikutnya yang paling terang.'],
  ] as Line[],
  chRideFail: [['me', 'Hampir! Nggak apa-apa, coba lagi aja, motornya nggak ke mana-mana.']] as Line[],
  chRideDone: (stars: number): Line[] => [['me', stars >= 3 ? 'Ngebut banget! Tapi tetap hati-hati, ya.' : 'Sampai juga! Jalan sejauh apa pun, ujungnya tetap ke kamu.']],
  popcornLines: ['Pop! Popcorn hangat, wangi mentega.', 'Galih: ambil yang banyak, semuanya buat kamu.', 'Pop pop pop! Wanginya bikin lapar.', 'Galih: yang karamel aku sisihin buat kamu, lho.', 'Popcorn ke-sekian… siapa yang ngitung, hehe.'],
  posLines: ['Pak Pos: surat untuk Galih sudah kuantar pagi tadi. Isinya rahasia, hehe.', 'Pak Pos: desa ini paling ramai kalau ada yang ulang tahun!', 'Pak Pos: hati-hati di jembatan selatan, anginnya sejuk banget.', 'Pak Pos: tadi Dek Bintang nitip salam buat kakak.'],
  kidAgain: ['Kak, kalau angin kencang layanganku bisa sampai awan!', 'Jangan lupa mampir ke panggung di tengah jembatan, pemandangannya bagus!', 'Kakek Laut itu kakekku, lho. Hehe.', 'Selamat ulang tahun, Kak!'],
  lautNight: [['laut', 'Malam begini ikan-ikannya suka naik ke permukaan. Mau coba?']] as Line[],
  lautAfter: ['Ikannya lagi malu-malu hari ini.', 'Laut tenang, hati tenang.', 'Kakek dulu juga suka ngajak nenek nonton film. Hehe.'],
  doorMissing: (missing: string[]): Line[] => [['note', `Belum boleh masuk! Kamu masih perlu: ${missing.join(', ')}. — G`]],
  meLater: ['Mau nonton lagi? Tinggal duduk di sofa.', 'Aku seneng banget kamu datang.', 'Choco kayaknya betah di sini.', 'Laptopnya boleh dibuka, ada kejutan kecil.'],
  allHearts: [
    ['me', 'Kamu nemu semua hati kecil yang aku sembunyiin? Teliti banget.'],
    ['me', 'Sebagai hadiah, ada catatan rahasia di laptop. Buka nanti, ya.'],
  ] as Line[],
}

// TODO(Galih): satu kalimat kenangan untuk tiap hati kecil yang ditemukan.
export const HEART_LINES = [
  'hati kecil #1 · kamu orang pertama yang aku kabarin kalau ada apa-apa.',
  'hati kecil #2 · suara ketawamu itu lagu favoritku.',
  'hati kecil #3 · makasih sudah sabar sama aku.',
  'hati kecil #4 · aku suka caramu cerita panjang lebar.',
  'hati kecil #5 · jembatan ini aku bikin biar kamu nggak pernah jauh.',
  'hati kecil #6 · bunga paling cantik tetap kamu.',
  'hati kecil #7 · semoga semua doamu tahun ini dikabulkan.',
  'hati kecil #8 · aku bangga sama kamu, selalu.',
]

// TODO(Galih): catatan rahasia setelah semua hati kecil ditemukan.
export const SECRET_NOTE = {
  title: 'catatan rahasia',
  text: 'Kalau kamu baca ini, berarti kamu keliling desa sampai ke pojok-pojoknya. Itu kamu banget: teliti, sabar, dan nggak gampang menyerah. Aku sayang kamu.',
}
