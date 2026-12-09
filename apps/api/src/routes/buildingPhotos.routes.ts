import { Router, raw } from 'express';
import { eq, sql } from 'drizzle-orm';
import { db } from '../config/database.js';
import { buildings, buildingPhotos } from '../db/schema/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

// Foto gedung: satu foto per gedung, dikirim sebagai badan biner mentah
// (Content-Type image/jpeg|png|webp), bukan multipart, jadi tidak perlu multer.
// Frontend sudah mengecilkan foto (maks 1600 px, JPEG), biasanya < 500 KB.
const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'] as const;

// Cek isi file (magic bytes), jangan hanya percaya header Content-Type.
function sniff(buf: Buffer): (typeof ALLOWED)[number] | null {
    if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
    if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
    if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
    return null;
}

async function requireBuilding(id: string) {
    const [b] = await db.select({ id: buildings.id }).from(buildings).where(eq(buildings.id, id));
    if (!b) throw new AppError('Gedung tidak ditemukan', 404);
}

// Daftar gedung yang punya foto (tanpa isi foto), supaya kartu gedung tidak
// perlu menembak satu request 404 per gedung. updatedAt dipakai sebagai versi.
router.get('/building-photos', authenticate, async (_req, res, next) => {
    try {
        const rows = await db
            .select({ buildingId: buildingPhotos.buildingId, updatedAt: buildingPhotos.updatedAt })
            .from(buildingPhotos);
        res.json({ success: true, data: rows });
    } catch (error) {
        next(error);
    }
});

// Semua user yang login boleh melihat foto. Frontend mengambilnya lewat fetch
// dengan header Authorization lalu menampilkannya sebagai blob URL.
//   ?size=thumb  -> thumbnail kecil (jatuh ke foto penuh kalau belum ada thumbnail)
//   ?v=<versi>   -> URL berversi: boleh di-cache lama karena versi berubah tiap foto diganti
router.get('/buildings/:id/photo', authenticate, async (req, res, next) => {
    try {
        const wantThumb = req.query.size === 'thumb';
        const [photo] = await db
            .select({
                mimeType: buildingPhotos.mimeType,
                updatedAt: buildingPhotos.updatedAt,
                // Ambil hanya blob yang diperlukan (foto penuh bisa ratusan KB).
                blob: wantThumb ? buildingPhotos.thumb : buildingPhotos.data,
            })
            .from(buildingPhotos)
            .where(eq(buildingPhotos.buildingId, req.params.id));
        if (!photo) throw new AppError('Gedung ini belum punya foto', 404);

        let body: Buffer | null | undefined = photo.blob;
        let mimeType = photo.mimeType;
        // Thumbnail belum ada -> kirim foto penuh, tapi jangan di-cache lama
        // (thumbnail bisa menyusul dengan versi yang sama).
        const fellBack = wantThumb && !body;
        if (!body) {
            // Foto lama tanpa thumbnail: kirim foto penuh.
            const [full] = await db.select({ data: buildingPhotos.data }).from(buildingPhotos)
                .where(eq(buildingPhotos.buildingId, req.params.id));
            body = full?.data;
        } else if (wantThumb) {
            mimeType = 'image/jpeg';
        }
        if (!body) throw new AppError('Gedung ini belum punya foto', 404);

        res.set('Content-Type', mimeType);
        res.set('Cache-Control', req.query.v && !fellBack
            ? 'private, max-age=31536000, immutable'
            // Tanpa versi: browser boleh menyimpan, tapi wajib cek ulang (ETag -> 304).
            : 'private, no-cache');
        res.set('Last-Modified', new Date(photo.updatedAt).toUTCString());
        res.send(body);
    } catch (error) {
        next(error);
    }
});

// Unggah / ganti foto. HANYA admin.
router.put(
    '/buildings/:id/photo',
    authenticate,
    authorize('admin'),
    raw({ type: [...ALLOWED], limit: MAX_BYTES }),
    async (req, res, next) => {
        try {
            await requireBuilding(req.params.id);
            const body = req.body;
            if (!Buffer.isBuffer(body) || body.length === 0) {
                throw new AppError('Kirim file foto (JPEG, PNG, atau WebP) sebagai badan request', 400);
            }
            const mimeType = sniff(body);
            if (!mimeType) throw new AppError('File bukan foto JPEG, PNG, atau WebP', 400);

            // Ganti foto = thumbnail lama dibuang (frontend langsung mengirim yang baru).
            await db.insert(buildingPhotos)
                .values({ buildingId: req.params.id, mimeType, data: body, thumb: null })
                .onDuplicateKeyUpdate({ set: { mimeType, data: body, thumb: null, updatedAt: new Date() } });
            res.json({ success: true, data: { buildingId: req.params.id, mimeType, bytes: body.length } });
        } catch (error) {
            next(error);
        }
    },
);

// Simpan thumbnail (JPEG kecil) untuk foto yang sudah ada. HANYA admin.
router.put(
    '/buildings/:id/photo/thumb',
    authenticate,
    authorize('admin'),
    raw({ type: 'image/jpeg', limit: 512 * 1024 }),
    async (req, res, next) => {
        try {
            const body = req.body;
            if (!Buffer.isBuffer(body) || body.length === 0 || sniff(body) !== 'image/jpeg') {
                throw new AppError('Thumbnail harus file JPEG', 400);
            }
            const [photo] = await db.select({ id: buildingPhotos.buildingId }).from(buildingPhotos)
                .where(eq(buildingPhotos.buildingId, req.params.id));
            if (!photo) throw new AppError('Unggah foto utama dulu', 404);
            // updatedAt sengaja tidak diubah: versi foto tetap sama dengan foto utama.
            await db.update(buildingPhotos)
                .set({ thumb: body, updatedAt: sql`${buildingPhotos.updatedAt}` })
                .where(eq(buildingPhotos.buildingId, req.params.id));
            res.json({ success: true, data: { buildingId: req.params.id, bytes: body.length } });
        } catch (error) {
            next(error);
        }
    },
);

// Hapus foto. HANYA admin.
router.delete('/buildings/:id/photo', authenticate, authorize('admin'), async (req, res, next) => {
    try {
        await requireBuilding(req.params.id);
        await db.delete(buildingPhotos).where(eq(buildingPhotos.buildingId, req.params.id));
        res.json({ success: true, data: { buildingId: req.params.id } });
    } catch (error) {
        next(error);
    }
});

export default router;
