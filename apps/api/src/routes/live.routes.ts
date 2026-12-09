import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { liveStore } from '../worker/liveStore.js';

const router = Router();

// Snapshot live map: nilai terakhir per gedung dari MQTT (bukan simulasi).
router.get('/live/buildings', authenticate, (_req, res) => {
    const now = Date.now();
    const data = liveStore.getAll().map((snap) => {
        // Total daya aktif gedung = jumlah parameter 'power' dari semua sensor (kW).
        let powerKw = 0;
        let hasPower = false;
        for (const params of Object.values(snap.sensors)) {
            const p = params.power;
            if (p && Number.isFinite(p.value)) {
                powerKw += p.value;
                hasPower = true;
            }
        }
        return {
            zoneCode: snap.zoneCode,
            buildingCode: snap.buildingCode,
            online: liveStore.isOnline(snap, now),
            lastSeen: snap.lastSeen,
            powerKw: hasPower ? Number(powerKw.toFixed(3)) : null,
            sensors: snap.sensors,
        };
    });

    res.json({ success: true, data, generatedAt: new Date(now).toISOString() });
});

export default router;
