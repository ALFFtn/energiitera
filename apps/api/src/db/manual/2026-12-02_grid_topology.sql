-- Topologi jaringan di live map: Sumber PLN -> Trafo -> Gedung.
-- Aditif: hanya menambah kolom nullable + foreign key; tidak mengubah/menghapus data.
-- Jalankan SEKALI, SETELAH 2026-12-02_grid_assets.sql. Kompatibel MySQL 8 dan MariaDB.
-- (Jangan pakai `migrate` profile tools di server; lihat HANDOFF.md §2.)

-- Trafo -> sumber PLN yang menyuplainya.
ALTER TABLE `grid_assets`
  ADD COLUMN `parent_id` varchar(36) NULL AFTER `notes`,
  ADD CONSTRAINT `grid_assets_parent_fk`
    FOREIGN KEY (`parent_id`) REFERENCES `grid_assets` (`id`) ON DELETE SET NULL;

-- Gedung -> trafo yang menyuplainya.
ALTER TABLE `buildings`
  ADD COLUMN `feeder_asset_id` varchar(36) NULL AFTER `map_coordinates`,
  ADD CONSTRAINT `buildings_feeder_asset_fk`
    FOREIGN KEY (`feeder_asset_id`) REFERENCES `grid_assets` (`id`) ON DELETE SET NULL;
