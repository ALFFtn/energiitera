import { mysqlTable, varchar, timestamp, customType } from 'drizzle-orm/mysql-core';
import { buildings } from './buildings';

// MEDIUMBLOB (maks 16 MB). mysql2 mengembalikan Buffer.
const mediumBlob = customType<{ data: Buffer; driverData: Buffer }>({
    dataType: () => 'mediumblob',
});

/**
 * Foto utama tiap gedung (satu foto per gedung).
 * Disimpan di database, bukan di disk container, supaya tidak hilang saat
 * container API di-rebuild dan ikut ter-backup bersama volume MySQL.
 * Frontend mengecilkan foto sebelum upload (lihat BuildingPhoto.tsx).
 * Tabel dibuat lewat SQL manual 2026-12-09_building_photos.sql.
 */
export const buildingPhotos = mysqlTable('building_photos', {
    buildingId: varchar('building_id', { length: 36 })
        .primaryKey()
        .references(() => buildings.id, { onDelete: 'cascade' }),
    mimeType: varchar('mime_type', { length: 20 }).notNull(),
    data: mediumBlob('data').notNull(),
    // Thumbnail kecil (±256 px) untuk kartu gedung; dibuat frontend saat upload.
    // NULL = belum ada (mis. foto lama), frontend jatuh ke foto penuh.
    thumb: mediumBlob('thumb'),
    updatedAt: timestamp('updated_at').notNull().defaultNow().onUpdateNow(),
});

export type BuildingPhoto = typeof buildingPhotos.$inferSelect;
