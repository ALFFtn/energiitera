import { API_URL, getAuthHeaders } from '../../config/api';

// Versi foto per gedung (buildingId -> updatedAt). Satu request untuk semua gedung.
export async function fetchPhotoVersions(): Promise<Map<string, string>> {
    const res = await fetch(`${API_URL}/api/building-photos`, { headers: getAuthHeaders() });
    const json = await res.json().catch(() => null);
    const map = new Map<string, string>();
    if (res.ok && json?.success) {
        for (const r of json.data as { buildingId: string; updatedAt: string }[]) map.set(r.buildingId, r.updatedAt);
    }
    return map;
}
