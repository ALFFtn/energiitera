-- Foto gedung (satu foto per gedung), disimpan di database.
-- Aditif: hanya membuat tabel baru, tidak mengubah/menghapus data lain.
-- Jalankan SEKALI. Kompatibel MySQL 8 dan MariaDB.
-- (Jangan pakai `migrate` profile tools di server; lihat CLAUDE.md / HANDOFF.md §2.)
--
-- Charset/collation tabel mengikuti default database. Kalau FK gagal (errno 3780),
-- samakan dengan tabel `buildings` (cek `SHOW CREATE TABLE buildings`).
CREATE TABLE IF NOT EXISTS `building_photos` (
  `building_id` varchar(36) NOT NULL,
  `mime_type` varchar(20) NOT NULL,
  `data` mediumblob NOT NULL,
  `thumb` mediumblob NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`building_id`),
  CONSTRAINT `building_photos_building_fk`
    FOREIGN KEY (`building_id`) REFERENCES `buildings` (`id`) ON DELETE CASCADE
);
