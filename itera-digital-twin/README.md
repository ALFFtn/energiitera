# Digital Twin Listrik ITERA (prototipe)

Live map jaringan listrik kampus ITERA sebagai globe 3D (CesiumJS) di atas citra satelit dengan data simulasi: aliran daya realtime, pembebanan kabel dan trafo, PLTS 1 MWp, dua incoming PLN, alarm, dan simulasi what-if breaker trip.

Pengunjung hanya bisa melihat. Admin yang sudah login bisa menggeser jalur kabel, menambah/menghapus gedung dan gardu, dan mengubah spesifikasinya. Perubahan disimpan di server dan langsung terlihat oleh semua pengunjung (dicek tiap 20 detik).

## Menjalankan
Butuh Node.js 18+ (tanpa `npm install`).

    node server.js

Buka http://localhost:3000. Saat pertama dijalankan, server membuat akun admin dan menampilkan kata sandi acak sekali di terminal.

| Perintah / variabel | Fungsi |
|---|---|
| `node server.js set-password [nama]` | Ganti kata sandi admin (min. 10 karakter) |
| `ADMIN_USER`, `ADMIN_PASSWORD` | Akun admin awal (hanya dipakai kalau `data/admin.json` belum ada) |
| `PORT` | Port, default 3000 |
| `HOST` | Default `127.0.0.1` (hanya komputer ini). Pakai `0.0.0.0` agar bisa diakses dari jaringan kampus |
| `TRUST_PROXY=1` | Percayai `X-Forwarded-For/Proto` kalau ada reverse proxy (nginx, Caddy) |

Kalau dibuka dari internet atau jaringan kampus, taruh di belakang HTTPS (reverse proxy) supaya kata sandi tidak lewat teks biasa.

## Berkas
- `server.js`: server statis + login admin + API penyimpanan.
- `public/`: `index.html`, `style.css`, `app.js` (halaman).
- `data/` (dibuat otomatis, tidak ikut git): `admin.json` (hash kata sandi), `model.json` (data jaringan), `backups/` (50 versi terakhir).

Tanpa server (misalnya `index.html` dibuka langsung atau di hosting statis), halaman tetap jalan sebagai mode lihat saja dengan data bawaan.

Lihat `CLAUDE.md` untuk konteks lengkap dan langkah berikutnya.
