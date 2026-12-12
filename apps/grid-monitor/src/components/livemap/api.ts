import { API_URL, getAuthHeaders } from '../../config/api';

// Aset jaringan di live map selain gedung.
export type AssetKind = 'pln' | 'trafo';

export interface GridAsset {
    id: string;
    kind: AssetKind;
    code: string;
    name: string;
    lat: number;
    lng: number;
    capacityKva: number | null;
    voltage: string | null;
    notes: string | null;
    // Trafo: id aset hulu (Sumber PLN atau trafo lain) yang menyuplainya. PLN: selalu null.
    parentId: string | null;
    // Titik belokan kabel hulu -> aset ini. MariaDB bisa mengirim JSON sebagai teks; pakai parseRoute().
    parentRoute?: unknown;
}

export type GridAssetInput = Omit<GridAsset, 'id' | 'parentRoute'>;

// Titik belokan kabel: [lng, lat].
export type RoutePoint = [number, number];

export function parseRoute(v: unknown): RoutePoint[] {
    let r = v;
    if (typeof r === 'string') {
        try { r = JSON.parse(r); } catch { return []; }
    }
    if (!Array.isArray(r)) return [];
    return r.filter((p): p is RoutePoint =>
        Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]));
}

// Semua aset di hilir `id` (trafo yang disuplai langsung atau lewat trafo lain).
export function descendantsOf(id: string, assets: GridAsset[]): Set<string> {
    const out = new Set<string>();
    const stack = [id];
    while (stack.length) {
        const cur = stack.pop()!;
        for (const a of assets) {
            if (a.parentId === cur && !out.has(a.id) && a.id !== id) {
                out.add(a.id);
                stack.push(a.id);
            }
        }
    }
    return out;
}

export const ASSET_LABEL: Record<AssetKind, string> = {
    pln: 'PLN Supply',
    trafo: 'Transformer',
};

export interface ZoneOption {
    id: string;
    code: string;
    name: string;
}

export interface BuildingInfo {
    id: string;
    code: string;
    name: string;
    status: string;
    // Posisi + kotak gedung di peta: { lat, lng, w, d, rot, fl, fh } (lihat coordsOf di LiveMap.tsx).
    mapCoordinates: { lat?: number; lng?: number; lon?: number; w?: number; d?: number; rot?: number; fl?: number; fh?: number } | string | null;
    zone?: ZoneOption | null;
    // Trafo (grid_assets) yang menyuplai gedung ini.
    feederAssetId?: string | null;
    // Titik belokan kabel trafo -> gedung (JSON, bisa berupa teks dari MariaDB).
    feederRoute?: unknown;
}

export interface LiveSnapshot {
    zoneCode: string;
    buildingCode: string;
    online: boolean;
    lastSeen: string;
    powerKw: number | null;
    sensors: Record<string, Record<string, { value: number; unit: string; ts: string }>>;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${API_URL}${path}`, {
        ...init,
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders(), ...(init.headers ?? {}) },
    });
    let json: { success?: boolean; data?: T; error?: string } | null = null;
    try {
        json = await res.json();
    } catch {
        // Respons bukan JSON
    }
    if (!res.ok || !json?.success) {
        if (res.status === 403) throw new Error('Hanya admin yang boleh melakukan ini.');
        throw new Error(json?.error || `HTTP ${res.status}`);
    }
    return json.data as T;
}

export const fetchAssets = () => request<GridAsset[]>('/api/grid-assets');

export const createAsset = (body: GridAssetInput) =>
    request<GridAsset>('/api/grid-assets', { method: 'POST', body: JSON.stringify(body) });

export const updateAsset = (id: string, body: Partial<GridAssetInput>) =>
    request<GridAsset>(`/api/grid-assets/${id}`, { method: 'PUT', body: JSON.stringify(body) });

export const deleteAsset = (id: string) =>
    request<{ id: string }>(`/api/grid-assets/${id}`, { method: 'DELETE' });

export const createBuilding = (body: {
    zoneId: string;
    code: string;
    name: string;
    mapCoordinates: Record<string, number>;
}) => request<{ id: string; code: string }>('/api/buildings', { method: 'POST', body: JSON.stringify(body) });

// Atur trafo yang menyuplai gedung (null = putuskan sambungan).
export const setBuildingFeeder = (buildingId: string, trafoId: string | null) =>
    request<{ id: string; feederAssetId: string | null }>(`/api/buildings/${buildingId}/feeder`, {
        method: 'PUT',
        body: JSON.stringify({ trafoId }),
    });

// Simpan titik belokan kabel ([] = garis lurus).
export const setAssetRoute = (assetId: string, route: RoutePoint[]) =>
    request<{ id: string; route: RoutePoint[] }>(`/api/grid-assets/${assetId}/route`, {
        method: 'PUT',
        body: JSON.stringify({ route }),
    });

export const setBuildingRoute = (buildingId: string, route: RoutePoint[]) =>
    request<{ id: string; route: RoutePoint[] }>(`/api/buildings/${buildingId}/feeder-route`, {
        method: 'PUT',
        body: JSON.stringify({ route }),
    });
