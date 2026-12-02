import { Router } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { db } from '../config/database.js';
import { buildings, gridAssets, GRID_ASSET_KINDS } from '../db/schema/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

// Topologi yang diizinkan (radial): Sumber PLN -> Trafo (-> Trafo ...) -> Gedung.
//   - trafo.parentId  = id aset 'pln' ATAU 'trafo' lain (null = belum tersambung); tanpa putaran
//   - pln.parentId    = selalu null
//   - building.feederAssetId = id aset kind 'trafo' (atau null)
// Jalur kabel (titik belokan) disimpan di sisi hilir: grid_assets.parent_route dan
// buildings.feeder_route, berupa [[lng, lat], ...]. Ganti sumber = jalur di-reset.

const assetBody = z.object({
    kind: z.enum(GRID_ASSET_KINDS),
    code: z.string().trim().min(1, 'Kode wajib diisi').max(30),
    name: z.string().trim().min(1, 'Nama wajib diisi').max(100),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    capacityKva: z.number().int().positive().nullable().optional(),
    voltage: z.string().trim().max(30).nullable().optional(),
    notes: z.string().max(2000).nullable().optional(),
    parentId: z.string().max(36).nullable().optional(),
});

const createSchema = z.object({ body: assetBody });
const updateSchema = z.object({ body: assetBody.partial() });
const feederSchema = z.object({ body: z.object({ trafoId: z.string().max(36).nullable() }) });

// Titik belokan kabel: maksimal 200 titik [lng, lat].
const routeBody = z.array(z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])).max(200);
const routeSchema = z.object({ body: z.object({ route: routeBody }) });

// Ambil field satu per satu (validate() tidak mengganti req.body dengan hasil parse).
function pick(body: Record<string, unknown>, partial: boolean) {
    const parsed = (partial ? assetBody.partial() : assetBody).parse(body);
    return {
        ...(parsed.kind !== undefined && { kind: parsed.kind }),
        ...(parsed.code !== undefined && { code: parsed.code }),
        ...(parsed.name !== undefined && { name: parsed.name }),
        ...(parsed.lat !== undefined && { lat: parsed.lat }),
        ...(parsed.lng !== undefined && { lng: parsed.lng }),
        ...(parsed.capacityKva !== undefined && { capacityKva: parsed.capacityKva }),
        ...(parsed.voltage !== undefined && { voltage: parsed.voltage || null }),
        ...(parsed.notes !== undefined && { notes: parsed.notes || null }),
        ...(parsed.parentId !== undefined && { parentId: parsed.parentId || null }),
    };
}

// Pastikan parentId cocok: hanya trafo yang punya sumber, sumbernya PLN atau trafo lain,
// dan tidak membentuk putaran (T1 <- T2 <- T1).
async function checkParent(kind: string, parentId: string | null | undefined, selfId?: string) {
    if (!parentId) return;
    if (kind !== 'trafo') throw new AppError('Hanya trafo yang bisa diberi sumber', 400);
    if (parentId === selfId) throw new AppError('Aset tidak bisa menyuplai dirinya sendiri', 400);
    const [parent] = await db.select().from(gridAssets).where(eq(gridAssets.id, parentId));
    if (!parent) throw new AppError('Sumber tidak ditemukan', 400);
    if (parent.kind !== 'pln' && parent.kind !== 'trafo') throw new AppError('Sumber trafo harus Sumber PLN atau trafo', 400);
    if (!selfId) return; // aset baru belum punya hilir, tidak mungkin berputar
    // Telusuri ke hulu dari sumber baru; kalau ketemu aset ini sendiri, berarti berputar.
    let cur: string | null = parent.parentId;
    for (let depth = 0; cur && depth < 200; depth++) {
        if (cur === selfId) throw new AppError('Sambungan ini membuat putaran: sumber yang dipilih disuplai oleh trafo ini', 400);
        const [row] = await db.select({ parentId: gridAssets.parentId }).from(gridAssets).where(eq(gridAssets.id, cur));
        cur = row?.parentId ?? null;
    }
}

function isDuplicate(error: unknown): boolean {
    return typeof error === 'object' && error !== null && (error as { code?: string }).code === 'ER_DUP_ENTRY';
}

// Semua user yang login boleh melihat aset di peta.
router.get('/grid-assets', authenticate, async (_req, res, next) => {
    try {
        const rows = await db.select().from(gridAssets);
        res.json({ success: true, data: rows });
    } catch (error) {
        next(error);
    }
});

// Menambah, mengubah, menghapus: HANYA admin.
router.post('/grid-assets', authenticate, authorize('admin'), validate(createSchema), async (req, res, next) => {
    try {
        const values = pick(req.body, false) as typeof gridAssets.$inferInsert;
        if (values.kind === 'pln') values.parentId = null;
        await checkParent(values.kind, values.parentId);
        const id = crypto.randomUUID();
        await db.insert(gridAssets).values({ ...values, id });
        const [row] = await db.select().from(gridAssets).where(eq(gridAssets.id, id));
        res.status(201).json({ success: true, data: row });
    } catch (error) {
        if (isDuplicate(error)) return next(new AppError('Kode aset sudah dipakai', 409));
        next(error);
    }
});

router.put('/grid-assets/:id', authenticate, authorize('admin'), validate(updateSchema), async (req, res, next) => {
    try {
        const id = req.params.id;
        const [existing] = await db.select().from(gridAssets).where(eq(gridAssets.id, id));
        if (!existing) throw new AppError('Aset tidak ditemukan', 404);

        const values: Partial<typeof gridAssets.$inferInsert> = pick(req.body, true);
        const kind = values.kind ?? existing.kind;
        if (kind === 'pln') values.parentId = null;
        await checkParent(kind, values.parentId !== undefined ? values.parentId : existing.parentId, id);
        // Sumber berganti: belokan kabel lama tidak berlaku lagi.
        if (values.parentId !== undefined && (values.parentId ?? null) !== (existing.parentId ?? null)) {
            values.parentRoute = null;
        }

        await db.transaction(async (tx) => {
            if (Object.keys(values).length > 0) {
                await tx.update(gridAssets).set(values).where(eq(gridAssets.id, id));
            }
            // Trafo hilir tetap sah (sumbernya boleh PLN atau trafo). Gedung hanya boleh
            // disuplai trafo, jadi putuskan kalau trafo diubah jadi PLN.
            if (existing.kind === 'trafo' && kind !== 'trafo') {
                await tx.update(buildings).set({ feederAssetId: null, feederRoute: null }).where(eq(buildings.feederAssetId, id));
            }
        });

        const [row] = await db.select().from(gridAssets).where(eq(gridAssets.id, id));
        res.json({ success: true, data: row });
    } catch (error) {
        if (isDuplicate(error)) return next(new AppError('Kode aset sudah dipakai', 409));
        next(error);
    }
});

router.delete('/grid-assets/:id', authenticate, authorize('admin'), async (req, res, next) => {
    try {
        const id = req.params.id;
        const [row] = await db.select().from(gridAssets).where(eq(gridAssets.id, id));
        if (!row) throw new AppError('Aset tidak ditemukan', 404);
        // Putuskan sambungan dulu (juga dijamin FK ON DELETE SET NULL bila SQL manual sudah dijalankan).
        await db.transaction(async (tx) => {
            await tx.update(gridAssets).set({ parentId: null, parentRoute: null }).where(eq(gridAssets.parentId, id));
            await tx.update(buildings).set({ feederAssetId: null, feederRoute: null }).where(eq(buildings.feederAssetId, id));
            await tx.delete(gridAssets).where(eq(gridAssets.id, id));
        });
        res.json({ success: true, data: { id: row.id } });
    } catch (error) {
        next(error);
    }
});

// Atur trafo yang menyuplai sebuah gedung (null = putuskan). HANYA admin.
router.put('/buildings/:id/feeder', authenticate, authorize('admin'), validate(feederSchema), async (req, res, next) => {
    try {
        const trafoId: string | null = req.body.trafoId || null;
        const [building] = await db.select().from(buildings).where(eq(buildings.id, req.params.id));
        if (!building) throw new AppError('Gedung tidak ditemukan', 404);
        if (trafoId) {
            const [trafo] = await db.select().from(gridAssets)
                .where(and(eq(gridAssets.id, trafoId), eq(gridAssets.kind, 'trafo')));
            if (!trafo) throw new AppError('Trafo tidak ditemukan', 400);
        }
        const changed = (building.feederAssetId ?? null) !== trafoId;
        await db.update(buildings)
            .set(changed ? { feederAssetId: trafoId, feederRoute: null } : { feederAssetId: trafoId })
            .where(eq(buildings.id, building.id));
        res.json({ success: true, data: { id: building.id, feederAssetId: trafoId } });
    } catch (error) {
        next(error);
    }
});

// Simpan titik belokan kabel hulu -> trafo ([] = garis lurus). HANYA admin.
router.put('/grid-assets/:id/route', authenticate, authorize('admin'), validate(routeSchema), async (req, res, next) => {
    try {
        const route = routeBody.parse(req.body.route);
        const [row] = await db.select().from(gridAssets).where(eq(gridAssets.id, req.params.id));
        if (!row) throw new AppError('Aset tidak ditemukan', 404);
        if (!row.parentId) throw new AppError('Aset ini belum tersambung ke sumber, belum ada kabel', 400);
        await db.update(gridAssets).set({ parentRoute: route.length ? route : null }).where(eq(gridAssets.id, row.id));
        res.json({ success: true, data: { id: row.id, route } });
    } catch (error) {
        next(error);
    }
});

// Simpan titik belokan kabel trafo -> gedung ([] = garis lurus). HANYA admin.
router.put('/buildings/:id/feeder-route', authenticate, authorize('admin'), validate(routeSchema), async (req, res, next) => {
    try {
        const route = routeBody.parse(req.body.route);
        const [building] = await db.select().from(buildings).where(eq(buildings.id, req.params.id));
        if (!building) throw new AppError('Gedung tidak ditemukan', 404);
        if (!building.feederAssetId) throw new AppError('Gedung belum tersambung ke trafo, belum ada kabel', 400);
        await db.update(buildings).set({ feederRoute: route.length ? route : null }).where(eq(buildings.id, building.id));
        res.json({ success: true, data: { id: building.id, route } });
    } catch (error) {
        next(error);
    }
});

export default router;
