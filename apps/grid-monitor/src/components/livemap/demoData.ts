import type { BuildingInfo, GridAsset, LiveSnapshot } from './api';

// Data simulasi lokal untuk halaman Demo Live Map (/demo/live-map).
// Tidak memanggil API/socket sungguhan; semua angka di-jitter di browser.

export const DEMO_ASSETS: GridAsset[] = [
    {
        id: 'demo-pln-1',
        kind: 'pln',
        code: 'PLN-1',
        name: 'Incoming PLN Demo (20 kV)',
        lat: -5.3592,
        lng: 105.3106,
        capacityKva: 2000,
        voltage: '20 kV',
        notes: 'Main supply of the demo simulation',
        parentId: null,
        parentRoute: null,
    },
    {
        id: 'demo-t1',
        kind: 'trafo',
        code: 'T1',
        name: 'West Transformer Substation (Demo)',
        lat: -5.3584,
        lng: 105.3122,
        capacityKva: 630,
        voltage: '20/0,4 kV',
        notes: 'Supplies the west area (simulated)',
        parentId: 'demo-pln-1',
        parentRoute: [[105.3114, -5.359]],
    },
    {
        id: 'demo-t2',
        kind: 'trafo',
        code: 'T2',
        name: 'East Transformer Substation (Demo)',
        lat: -5.3574,
        lng: 105.3142,
        capacityKva: 400,
        voltage: '20/0,4 kV',
        notes: 'Supplies the east laboratories (simulated)',
        parentId: 'demo-t1',
        parentRoute: [[105.3132, -5.3579]],
    },
];

const DEMO_ZONE = { id: 'demo-zone', code: 'DEMO', name: 'Demo Zone' };

export const DEMO_BUILDINGS: BuildingInfo[] = [
    {
        id: 'demo-b-rek',
        code: 'DEMO-REK',
        name: 'Rectorate Building (Demo)',
        status: 'operational',
        mapCoordinates: { lat: -5.3588, lng: 105.3131, w: 50, d: 28, rot: 0, fl: 4, fh: 4 },
        zone: DEMO_ZONE,
        feederAssetId: 'demo-t1',
        feederRoute: [[105.3122, -5.3588]],
    },
    {
        id: 'demo-b-gku1',
        code: 'DEMO-GKU1',
        name: 'General Lecture Building 1 (Demo)',
        status: 'operational',
        mapCoordinates: { lat: -5.3578, lng: 105.3127, w: 55, d: 24, rot: 0, fl: 3, fh: 4 },
        zone: DEMO_ZONE,
        feederAssetId: 'demo-t1',
        feederRoute: [[105.3122, -5.3578]],
    },
    {
        id: 'demo-b-lab1',
        code: 'DEMO-LAB1',
        name: 'Integrated Lab 1 (Demo)',
        status: 'operational',
        mapCoordinates: { lat: -5.3571, lng: 105.3151, w: 46, d: 22, rot: 0, fl: 3, fh: 4 },
        zone: DEMO_ZONE,
        feederAssetId: 'demo-t2',
        feederRoute: [[105.3142, -5.3571]],
    },
    {
        id: 'demo-b-lab2',
        code: 'DEMO-LAB2',
        name: 'Integrated Lab 2 (Demo)',
        status: 'operational',
        mapCoordinates: { lat: -5.358, lng: 105.3153, w: 46, d: 22, rot: 0, fl: 3, fh: 4 },
        zone: DEMO_ZONE,
        feederAssetId: 'demo-t2',
        feederRoute: [[105.3142, -5.358]],
    },
    {
        id: 'demo-b-perp',
        code: 'DEMO-PERP',
        name: 'Central Library (Demo)',
        status: 'offline',
        mapCoordinates: { lat: -5.3595, lng: 105.3144, w: 44, d: 26, rot: 0, fl: 3, fh: 4 },
        zone: DEMO_ZONE,
        feederAssetId: 'demo-t1',
        feederRoute: [[105.3122, -5.3595]],
    },
];

const BASE_POWER_KW: Record<string, number> = {
    'demo-rek': 42.5,
    'demo-gku1': 36.2,
    'demo-lab1': 28.4,
    'demo-lab2': 19.8,
    'demo-perp': 0,
};

function jitter(value: number, base: number, step: number, min: number, max: number): number {
    const next = value + (Math.random() - 0.5) * step + (base - value) * 0.1;
    return Math.min(max, Math.max(min, Number(next.toFixed(2))));
}

function makeSensors(powerKw: number, ts: string): LiveSnapshot['sensors'] {
    const pf = 0.96;
    const vr = jitter(236.5, 237, 1.4, 228, 243);
    const vs = jitter(237.8, 237, 1.4, 228, 243);
    const vt = jitter(236.1, 237, 1.4, 228, 243);
    const totalCurrent = (powerKw * 1000) / (3 * 237 * pf);
    return {
        'lvmdp-1': {
            power: { value: Number(powerKw.toFixed(2)), unit: 'kW', ts },
            voltage_r: { value: vr, unit: 'V', ts },
            voltage_s: { value: vs, unit: 'V', ts },
            voltage_t: { value: vt, unit: 'V', ts },
            current_r: { value: Number((totalCurrent * 1.04).toFixed(2)), unit: 'A', ts },
            current_s: { value: Number((totalCurrent * 0.95).toFixed(2)), unit: 'A', ts },
            current_t: { value: Number((totalCurrent * 1.01).toFixed(2)), unit: 'A', ts },
            power_factor: { value: jitter(pf, 0.96, 0.015, 0.9, 1), unit: '', ts },
            frequency: { value: jitter(50.01, 50.0, 0.05, 49.8, 50.2), unit: 'Hz', ts },
        },
    };
}

export function createDemoLiveSnapshots(): Map<string, LiveSnapshot> {
    const now = new Date();
    const nowIso = now.toISOString();
    const staleIso = new Date(now.getTime() - 45 * 60 * 1000).toISOString();
    const map = new Map<string, LiveSnapshot>();

    for (const b of DEMO_BUILDINGS) {
        const key = b.code.toLowerCase();
        const online = b.status !== 'offline';
        const base = BASE_POWER_KW[key] ?? 20;
        const ts = online ? nowIso : staleIso;
        map.set(key, {
            zoneCode: 'DEMO',
            buildingCode: b.code,
            online,
            lastSeen: ts,
            powerKw: online ? base : 0,
            sensors: online ? makeSensors(base, ts) : { 'lvmdp-1': { power: { value: 0, unit: 'kW', ts } } },
        });
    }
    return map;
}

export function stepDemoLiveSnapshots(prev: Map<string, LiveSnapshot>): Map<string, LiveSnapshot> {
    const next = new Map(prev);
    const ts = new Date().toISOString();
    for (const [k, snap] of next) {
        if (!snap.online) continue;
        const base = BASE_POWER_KW[k] ?? 20;
        const curPower = snap.powerKw ?? base;
        const nextPower = jitter(curPower, base, 2.2, Math.max(5, base * 0.65), base * 1.35);
        next.set(k, {
            ...snap,
            lastSeen: ts,
            powerKw: nextPower,
            sensors: makeSensors(nextPower, ts),
        });
    }
    return next;
}
