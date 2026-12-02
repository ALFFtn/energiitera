-- Jalur kabel yang bisa dibelokkan di live map.
-- Aditif: hanya menambah kolom nullable; tidak mengubah/menghapus data.
-- Jalankan SEKALI, SETELAH 2026-12-02_grid_topology.sql. Kompatibel MySQL 8 dan MariaDB.
-- Isi kolom: array titik belokan [[lng, lat], ...]; NULL = garis lurus.

-- Kabel dari aset hulu (PLN atau trafo lain) ke trafo ini.
ALTER TABLE `grid_assets`
  ADD COLUMN `parent_route` json NULL AFTER `parent_id`;

-- Kabel dari trafo ke gedung ini.
ALTER TABLE `buildings`
  ADD COLUMN `feeder_route` json NULL AFTER `feeder_asset_id`;
