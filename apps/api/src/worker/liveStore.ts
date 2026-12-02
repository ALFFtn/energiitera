/**
 * Snapshot nilai terakhir per gedung dari data MQTT asli.
 *
 * Diisi dari event 'parameter' di worker (topik energy/buildings/{zone}/{gedung}/{sensor}/{param}).
 * Dipakai endpoint GET /api/live/buildings supaya halaman live map bisa
 * menampilkan kondisi terkini saat pertama dibuka, sebelum event socket berikutnya datang.
 * Hanya menyimpan di memori; data historis tetap lewat sensorReadingService -> database.
 */

export interface LiveParameter {
    value: number;
    unit: string;
    ts: string; // ISO timestamp
}

export interface LiveBuildingSnapshot {
    zoneCode: string;
    buildingCode: string;
    lastSeen: string;
    sensors: Record<string, Record<string, LiveParameter>>;
}

// Gedung dianggap online jika ada data dalam rentang ini.
export const LIVE_ONLINE_WINDOW_MS = 2 * 60 * 1000;

class LiveStore {
    private buildings = new Map<string, LiveBuildingSnapshot>();

    private key(zoneCode: string, buildingCode: string): string {
        return `${zoneCode.toLowerCase()}::${buildingCode.toLowerCase()}`;
    }

    update(
        zoneCode: string,
        buildingCode: string,
        sensorId: string,
        parameter: string,
        value: number,
        unit: string
    ): void {
        const k = this.key(zoneCode, buildingCode);
        const now = new Date().toISOString();

        let snap = this.buildings.get(k);
        if (!snap) {
            snap = { zoneCode, buildingCode, lastSeen: now, sensors: {} };
            this.buildings.set(k, snap);
        }

        snap.lastSeen = now;
        snap.sensors[sensorId] ??= {};
        snap.sensors[sensorId][parameter] = { value, unit, ts: now };
    }

    getAll(): LiveBuildingSnapshot[] {
        return Array.from(this.buildings.values());
    }

    getOne(zoneCode: string, buildingCode: string): LiveBuildingSnapshot | undefined {
        return this.buildings.get(this.key(zoneCode, buildingCode));
    }

    isOnline(snap: LiveBuildingSnapshot, now = Date.now()): boolean {
        return now - new Date(snap.lastSeen).getTime() <= LIVE_ONLINE_WINDOW_MS;
    }
}

export const liveStore = new LiveStore();
