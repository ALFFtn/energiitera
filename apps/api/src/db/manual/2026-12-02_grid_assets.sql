-- Tabel aset jaringan untuk live map (trafo dan sumber PLN).
-- Aditif: hanya membuat tabel baru, tidak mengubah/menghapus data lain.
-- Jalankan manual (lihat HANDOFF.md §2: jangan pakai `migrate` profile tools di server
-- karena ikut menjalankan seed yang menghapus data).
CREATE TABLE IF NOT EXISTS `grid_assets` (
  `id` varchar(36) NOT NULL,
  `kind` varchar(10) NOT NULL,
  `code` varchar(30) NOT NULL,
  `name` varchar(100) NOT NULL,
  `lat` double NOT NULL,
  `lng` double NOT NULL,
  `capacity_kva` int DEFAULT NULL,
  `voltage` varchar(30) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `grid_assets_code_unique` (`code`)
);
