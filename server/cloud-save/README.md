# Cloud save Desa Kecil

Server kecil (satu file, tanpa `npm install`) yang menyimpan progres game per kode rahasia. Butuh Node 18 ke atas.
Belum dipasang di mana pun: langkah di bawah dijalankan di VPS.

## 1. Pasang di VPS

```bash
sudo useradd --system --home /var/lib/gift-save --create-home gift-save
sudo mkdir -p /opt/gift-save
sudo cp server.mjs /opt/gift-save/
```

`/etc/systemd/system/gift-save.service` (cek letak node dengan `which node`):

```ini
[Unit]
Description=Cloud save Desa Kecil
After=network.target

[Service]
User=gift-save
ExecStart=/usr/bin/node /opt/gift-save/server.mjs
Environment=PORT=8787
Environment=DATA_DIR=/var/lib/gift-save/data
Environment=ALLOW_ORIGIN=https://ALAMAT-GAME
Restart=always
NoNewPrivileges=true
ProtectSystem=strict
ReadWritePaths=/var/lib/gift-save

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now gift-save
curl http://127.0.0.1:8787/health     # {"ok":true}
```

`ALLOW_ORIGIN` = alamat persis tempat game dibuka (`https://…`, tanpa garis miring di akhir). Lebih dari satu: pisahkan dengan koma.

## 2. Buka lewat nginx (wajib HTTPS)

Tambahkan di blok `server { … }` domain yang sudah punya sertifikat, lalu `sudo nginx -t && sudo systemctl reload nginx`:

```nginx
location /gift-save/ {
    proxy_pass http://127.0.0.1:8787/;
    proxy_set_header X-Real-IP $remote_addr;
    client_max_body_size 300k;
}
```

Kalau domainnya lewat Cloudflare, jangan aktifkan cache untuk alamat ini.

Cek dari luar: `curl https://DOMAIN/gift-save/health`

## 3. Sambungkan game

Isi `VITE_CLOUD_SAVE_URL=https://DOMAIN/gift-save` di Environment Variables hosting (atau `.env.local`), lalu **build & deploy ulang**.
Nilainya ditanam saat build, jadi mengganti env saja tidak cukup.

Tanda berhasil: di game, Pengaturan menampilkan "Kode cloud kamu" dan "tersimpan di cloud".

## Yang perlu diketahui

- Kode adalah satu-satunya kunci. Kode yang hilang tidak bisa dicari dari server: yang tersimpan hanya sidiknya (sha256).
- Data: `DATA_DIR/<sidik>.json`. Versi hari sebelumnya disimpan sebagai `<sidik>.<0-6>.bak` (nomor hari UTC, bergulir 7 hari).
- Memulihkan `.bak`: `systemctl stop gift-save`, salin `.bak` ke `.json`, naikkan angka `"rev"` di dalamnya melewati `rev` file yang diganti, pastikan pemiliknya `gift-save`, lalu `start`. Tanpa menaikkan `rev`, perangkat akan bertanya atau menimpa dengan versinya sendiri.
- Cadangan `.bak` ada di disk yang sama. Ikutkan `/var/lib/gift-save` ke backup VPS.
- Pengaturan lain: `HOST` (127.0.0.1), `MAX_SAVES` (500 kode), `RATE_PER_MIN` (120 permintaan per IP).

## API

| | |
| --- | --- |
| `GET /save` | `200 {rev, push, age, save}` atau `404` |
| `PUT /save` `{base, push, age, save}` | `200 {rev}`, atau `409 {doc}` kalau `base` bukan revisi terakhir |
| `GET /health` | `200 {ok}` |

Kode dikirim di header `Authorization: Bearer <16 huruf/angka>`, tidak pernah di URL, jadi tidak masuk access log.
