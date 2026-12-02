import { mysqlTable, varchar, text, timestamp, double, int, json } from 'drizzle-orm/mysql-core';
import crypto from 'crypto';

/**
 * Aset jaringan listrik yang tampil di live map selain gedung:
 * - 'pln'   : titik sumber/incoming PLN (mis. 20 kV)
 * - 'trafo' : trafo / gardu distribusi
 * Hanya admin yang boleh menambah, mengubah, atau menghapus (lihat gridAssets.routes.ts).
 */
export const GRID_ASSET_KINDS = ['pln', 'trafo'] as const;
export type GridAssetKind = (typeof GRID_ASSET_KINDS)[number];

export const gridAssets = mysqlTable('grid_assets', {
    id: varchar('id', { length: 36 }).primaryKey().$defaultFn(() => crypto.randomUUID()),
    kind: varchar('kind', { length: 10 }).notNull(),
    code: varchar('code', { length: 30 }).notNull().unique(),
    name: varchar('name', { length: 100 }).notNull(),
    lat: double('lat').notNull(),
    lng: double('lng').notNull(),
    // Trafo: kapasitas kVA. PLN: boleh kosong.
    capacityKva: int('capacity_kva'),
    // Contoh: "20 kV", "20/0,4 kV".
    voltage: varchar('voltage', { length: 30 }),
    notes: text('notes'),
    // Topologi: trafo -> id aset hulu yang menyuplainya (Sumber PLN ATAU trafo lain).
    // PLN: selalu null. FK ON DELETE SET NULL dipasang di SQL manual (2026-12-02_grid_topology.sql).
    parentId: varchar('parent_id', { length: 36 }),
    // Titik belokan kabel hulu -> aset ini: [[lng, lat], ...] (2026-12-02_cable_routes.sql).
    parentRoute: json('parent_route'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow().onUpdateNow(),
});

export type GridAsset = typeof gridAssets.$inferSelect;
export type NewGridAsset = typeof gridAssets.$inferInsert;
