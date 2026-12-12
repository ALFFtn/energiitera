# Digital Twin Listrik ITERA

Prototipe live map jaringan listrik kampus ITERA (Lampung Selatan, ±275 ha), berupa satu file `index.html` (HTML + CSS + JS murni, tanpa build step).

## Status saat ini
- Data masih SIMULASI. Denah, posisi gardu, rute dan ukuran kabel masih ilustratif, belum data aset ITERA. Yang diambil dari sumber publik hanya PLTS 1 MWp dan Kebun Raya ±75 ha.
- Sekitar 50% kawasan sudah berkabel. Jalur rencana digambar abu-abu putus-putus.
- Dua incoming PLN 20 kV (PLN 1 di gerbang, PLN 2 di barat laut). Kabel c2 (T1–T2) adalah tie normally open. Lokasi PLN 2 dan tie masih tebakan.
- Breaker HANYA dimonitor (status dari kontak bantu). Tombol di UI hanya simulasi what-if, tidak boleh jadi kontrol jarak jauh.

## Berkas
- `server.js`: server Node tanpa dependency. Statis dari `public/`, `/api/login`, `/api/logout`, `/api/me`, `GET/PUT /api/model`. Login admin dicek di server (scrypt, sesi cookie HttpOnly SameSite=Strict, batas 5 gagal/15 menit/IP). PUT memvalidasi dan membersihkan model, memakai `rev` untuk cegah tabrakan (409), menyimpan ke `data/model.json` + `data/backups/`.
- `public/index.html`, `public/style.css`, `public/app.js`: halaman. Kontrol admin diberi class `adm` (disembunyikan kecuali `body.is-admin`); itu hanya kenyamanan UI, keamanan ada di server.
- `data/` tidak ikut git (hash kata sandi dan data jaringan).

## Struktur kode (dalam public/app.js)
- Peta: CesiumJS 1.124.0 (CDN jsdelivr, `CESIUM_BASE_URL` di app.js) berupa globe 3D di atas citra satelit Esri World Imagery (toggle ke OSM), tanpa Cesium Ion/token dan tanpa terrain (permukaan = elipsoid). Butuh internet. CSP di server.js sudah mengizinkan jsdelivr, worker, dan `wasm-unsafe-eval` untuk Cesium.
- `N`: node `{name, kind:'pln'|'trafo'|'load'|'gen', ll:[lng,lat], planned, ...}`. Trafo: `kva`, `short`. Load: `peak`, `prof`. Load/gen: footprint `w,d,rot` (m, derajat), `fl` (lantai), `fh` (m/lantai). Gen: `kwp`.
- `C`: kabel `{id, a, b, v:'MV'|'LV', m:[[lng,lat]...] titik belokan, cap, planned, tie, gen, type}`. Ujung kabel mengikuti `N[a].ll` dan `N[b].ll`; panjang dihitung dari garis di peta (`calcLen`).
- Koordinat default diturunkan dari denah ilustratif lama lewat `xy2ll` (ORIGIN sekitar kampus ITERA, 1 unit ≈ 2,2 m). Masih ilustratif, belum data aset.
- `solve()`: BFS multi-sumber dari semua incoming PLN, aliran daya radial, deteksi paralel/loop, anti-islanding PLTS (semua node `gen`).
- `prof()`: profil beban per jenis gedung; PLTS mengikuti kurva matahari dan faktor awan.
- `paint()` menyinkronkan Cesium entity (`EN` node/gedung, `EC` kabel; id entity `n:<id>`, `c:<id>`, `cc:<id>` bayangan kabel, `h:<jenis>:<idx>` handle edit) tiap tick; `flowFrame()` menganimasikan titik aliran lewat PointPrimitiveCollection; `alarms / kpis / detail / trend`: panel. Klik node menampilkan koordinat (lintang, bujur) dengan tombol salin dan tautan Google Maps; admin bisa mengedit lat/lon lewat form.
- Mode edit: `showHandles()` (titik seret berupa entity point; drag lewat ScreenSpaceEventHandler, kamera dikunci selama drag), `addNode / addCable / delNode / delCable`, `editor()` (panel form mengambang di peta). Hanya admin: `setAdmin()`/`setEdit()`; `save()` mengirim PUT ke server (debounce, `rev`). Pengunjung memuat model dari `GET /api/model` dan menyegarkan tiap 20 detik. Ekspor JSON/GeoJSON terbuka untuk semua, impor dan reset hanya admin. Kalibrasi geser/putar/skala seluruh jaringan ada di `<details>` "Data jaringan dan kalibrasi posisi" (`xform`).

## Langkah berikutnya
1. Ganti koordinat dan topologi dengan data asli (kini bisa lewat mode edit atau impor JSON) (as-built drawing dari sarpras atau survei GPS gardu/panel).
2. Konfirmasi jumlah dan lokasi incoming PLN serta tie/ATS.
3. Sambungkan data asli: power meter Modbus atau ESP32 + PZEM → MQTT (topik `itera/power/<id>`, payload `{"p_kw","v","i","pf","ts"}`) → InfluxDB; halaman berlangganan lewat MQTT over WebSocket (mqtt.js).
4. Sudah pakai peta geografis (MapLibre). Tinggal ganti koordinat ke data asli.

## Cara jalan
`node server.js`, lalu buka http://localhost:3000 (lihat README.md). Tanpa server halaman jadi mode lihat saja.
