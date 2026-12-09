# CLAUDE.md — dashboard-energy (energiitera)

Monorepo: `apps/api` (Express + Drizzle + MySQL + MQTT worker) dan `apps/grid-monitor` (React + Vite).
Produksi jalan di server `listrik` (`~/dashboard-energy`) via Docker Compose: `dashboard-mysql`, `dashboard-api`, `dashboard-nginx`.

**Baca `HANDOFF.md` dulu.** Isinya cara operasi server, gotcha, riwayat, dan TODO. File ini hanya aturan wajib plus langkah deploy yang sedang tertunda.

## Aturan wajib
- **Jangan pernah** `docker compose --profile tools run migrate` atau `npm run db:seed` di server. Seed melakukan DELETE + CASCADE pada `buildings` dan menghapus semua data sensor asli (ratusan ribu baris).
- Perubahan skema DB **hanya** lewat SQL aditif di `apps/api/src/db/manual/`, diterapkan manual (lihat di bawah). Jangan pakai `drizzle-kit push`/`migrate` ke DB produksi.
- Jangan tulis password/token ke file yang di-commit. Kredensial ada di `.env` root (gitignored).
- Di server: perintah docker diawali `sg docker -c "..."`, `sudo` hanya bisa dijalankan manusia, dan `tsc` dijalankan dengan `node node_modules/typescript/bin/tsc` (lihat HANDOFF §2).
- Push ke `main` otomatis men-deploy **frontend saja** (`.github/workflows/deploy-frontend.yml`). **API dan DB tidak ikut** dan harus diperbarui manual di server.

## Deploy fitur Live Map (PR #1, branch `feature/live-map`) — BELUM diterapkan di server
Fitur: halaman `/live-map` (peta 3D CesiumJS dengan data MQTT asli), aset Sumber PLN/Trafo, topologi PLN → Trafo (→ Trafo) → Gedung, dan jalur kabel yang bisa dibelokkan admin.

Urutan **wajib**: DB dulu, lalu API, lalu frontend. API baru membaca kolom `buildings.feeder_asset_id` dan `buildings.feeder_route`, jadi kalau API naik sebelum SQL dijalankan, `GET /api/buildings` error dan dashboard kosong.

1. **Ambil kode** (setelah PR #1 di-merge ke `main`):
   `git pull origin main`
2. **Hitung baris sebagai sanity check** (catat hasilnya):
   ```sh
   ROOTPW=$(grep MYSQL_ROOT_PASSWORD .env | cut -d= -f2)
   sg docker -c "docker compose exec -T mysql mysql -uroot -p'$ROOTPW' dashboard_energy -e 'SELECT COUNT(*) FROM buildings; SELECT COUNT(*) FROM building_sensor_readings;'"
   ```
3. **Jalankan 3 file SQL, sekali saja, berurutan** (semuanya aditif: tabel baru plus kolom nullable dan FK `ON DELETE SET NULL`):
   ```sh
   for f in 2026-12-02_grid_assets.sql 2026-12-02_grid_topology.sql 2026-12-02_cable_routes.sql; do
     echo "== $f"
     sg docker -c "docker compose exec -T mysql mysql -uroot -p'$ROOTPW' dashboard_energy" < apps/api/src/db/manual/$f || break
   done
   ```
   - File 2 dan 3 memakai `ALTER TABLE ... ADD COLUMN` biasa. Kalau dijalankan dua kali akan error "Duplicate column". Itu tanda file sudah pernah diterapkan, bukan kerusakan, jadi **jangan** paksa ulang.
   - Kalau FK gagal (mis. errno 3780, collation tidak cocok), bandingkan `SHOW CREATE TABLE buildings` dengan `SHOW CREATE TABLE grid_assets`, samakan `CHARSET`/`COLLATE` tabel `grid_assets` dengan `buildings`, lalu ulangi. Tanya user dulu sebelum mengubah tabel yang sudah berisi data.
4. **Verifikasi skema**, lalu ulangi hitungan langkah 2. Hasilnya harus sama persis:
   ```sh
   sg docker -c "docker compose exec -T mysql mysql -uroot -p'$ROOTPW' dashboard_energy -e \"SHOW COLUMNS FROM grid_assets; SHOW COLUMNS FROM buildings LIKE 'feeder%';\""
   ```
   Yang diharapkan: `grid_assets` punya `parent_id` dan `parent_route`, dan `buildings` punya `feeder_asset_id` dan `feeder_route`.
5. **Rebuild API** (bukan `deploy.sh`, yang selalu `--no-cache`):
   `sg docker -c "docker compose build api && docker compose up -d api"`
6. **Frontend**: biasanya sudah otomatis lewat GitHub Actions saat merge ke `main`. Kalau tidak, jalankan manual:
   `sg docker -c "docker compose build nginx && docker compose up -d nginx"`
7. **Cek**:
   - `sg docker -c "docker compose logs --tail=50 api"`: tidak ada error SQL, dan worker MQTT tersambung.
   - Buka `/live-map` sebagai admin. Gedung dengan koordinat tampil sebagai kotak 3D, dan gedung yang mengirim MQTT berwarna hijau.
   - Buka sebagai viewer (`engineer@gridmonitor.iot`). Peta tampil, tanpa tombol tambah/edit.
   - `/monitoring` dan `/demo/live-map` tetap normal.
8. **Setelah sukses**: hapus bagian "BELUM diterapkan" ini (ganti jadi catatan singkat "diterapkan tanggal X"), dan tambahkan baris riwayat di `HANDOFF.md` §3.

### Catatan Live Map
- Endpoint baru:
  - `GET /api/live/buildings`
  - `GET|POST|PUT|DELETE /api/grid-assets`
  - `PUT /api/grid-assets/:id/route`
  - `PUT /api/buildings/:id/feeder`
  - `PUT /api/buildings/:id/feeder-route`
  Semua yang mengubah data hanya untuk admin.
- Koordinat dan ukuran kotak gedung disimpan di `buildings.map_coordinates` (JSON `{lat, lng, w, d, rot, fl, fh}`). Gedung tanpa `lat/lng` tidak tampil di peta. Isi lewat panel admin di `/live-map`.
- Labtek 3 (ENG-03) kira-kira di `-5.36033, 105.30906`. Gedung lain belum punya koordinat.
- Data MQTT tersambung ke gedung berdasarkan **kode**: topik `energy/buildings/{zona}/{KODE}/...` harus sama dengan `buildings.code`.
- Peta memuat CesiumJS dan citra Esri dari internet (CDN jsdelivr, server.arcgisonline.com). nginx saat ini tidak memasang CSP. Kalau nanti CSP ditambahkan, izinkan dua domain itu plus `worker-src blob:`, atau peta tidak tampil.
- Ada satu error `tsc` lama di `apps/grid-monitor/src/App.tsx` (`CommandCenter` tidak dipakai), sudah ada sejak sebelum live map. Lihat HANDOFF §4 #10.
