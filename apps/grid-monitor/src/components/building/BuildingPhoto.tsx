import { useCallback, useEffect, useRef, useState } from 'react';
import { API_URL, getAuthHeaders } from '../../config/api';

// Foto gedung (satu per gedung), dipakai di halaman detail gedung dan di live map.
// - Semua user yang login bisa melihat; klik foto = tampil besar.
// - Admin bisa unggah, ganti, dan hapus (server tetap menolak non-admin: 403).
// Foto diambil lewat fetch + header Authorization (endpoint butuh login), lalu
// ditampilkan sebagai blob URL.

const MAX_SIDE = 1600; // px, sisi terpanjang setelah dikecilkan
const JPEG_QUALITY = 0.82;
const THUMB_SIDE = 256; // px, untuk ikon di kartu gedung (cukup tajam untuk layar retina)
const THUMB_QUALITY = 0.8;
const MAX_UPLOAD_BYTES = 3.5 * 1024 * 1024; // di bawah batas API (4 MB)

interface BuildingPhotoProps {
    buildingId: string;
    buildingName?: string;
    canEdit?: boolean;
    // Kelas untuk kotak foto (atur lebar/rasio dari pemanggil).
    className?: string;
}

// Kecilkan foto di browser: sisi terpanjang maks `maxSide` px, JPEG. Foto HP 5–10 MB
// biasanya jadi 200–500 KB, jadi upload cepat dan lolos batas nginx/API.
async function shrinkImage(file: File, maxSide = MAX_SIDE, quality = JPEG_QUALITY): Promise<Blob> {
    // createImageBitmap mengikuti orientasi EXIF (foto HP tidak miring).
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot process images');
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) throw new Error('Could not convert the image to JPEG');
    return blob;
}

async function errorText(res: Response): Promise<string> {
    if (res.status === 403) return 'Only admins can change photos.';
    try {
        const j = await res.json();
        if (j?.error) return j.error;
    } catch {
        // bukan JSON
    }
    return `HTTP ${res.status}`;
}

export function BuildingPhoto({ buildingId, buildingName, canEdit = false, className = '' }: BuildingPhotoProps) {
    const [url, setUrl] = useState<string | null>(null);
    const [state, setState] = useState<'loading' | 'none' | 'ok' | 'error'>('loading');
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState<string | null>(null);
    const [zoom, setZoom] = useState(false);
    const fileRef = useRef<HTMLInputElement>(null);

    const load = useCallback(async (signal?: AbortSignal) => {
        setState('loading');
        try {
            const res = await fetch(`${API_URL}/api/buildings/${buildingId}/photo`, { headers: getAuthHeaders(), signal });
            if (res.status === 404) {
                setUrl(null);
                setState('none');
                return;
            }
            if (!res.ok) throw new Error(await errorText(res));
            const blob = await res.blob();
            setUrl(URL.createObjectURL(blob));
            setState('ok');
        } catch (err) {
            if ((err as Error).name === 'AbortError') return;
            setState('error');
        }
    }, [buildingId]);

    useEffect(() => {
        const ctrl = new AbortController();
        setMsg(null);
        setZoom(false);
        load(ctrl.signal);
        return () => ctrl.abort();
    }, [load]);

    // Lepas blob URL lama supaya memori tidak bocor.
    useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

    // Esc menutup tampilan besar.
    useEffect(() => {
        if (!zoom) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setZoom(false); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [zoom]);

    const upload = async (file: File) => {
        if (!file.type.startsWith('image/')) return setMsg('Choose an image file (JPG, PNG or WebP).');
        setBusy(true);
        setMsg('Resizing photo…');
        try {
            let blob: Blob;
            try {
                blob = await shrinkImage(file);
            } catch {
                throw new Error('This browser does not support the photo format (e.g. HEIC). Save it again as JPG and try again.');
            }
            if (blob.size > MAX_UPLOAD_BYTES) throw new Error('The photo is still too large after resizing.');
            setMsg('Uploading…');
            const res = await fetch(`${API_URL}/api/buildings/${buildingId}/photo`, {
                method: 'PUT',
                headers: { ...getAuthHeaders(), 'Content-Type': 'image/jpeg' },
                body: blob,
            });
            if (!res.ok) throw new Error(await errorText(res));
            // Thumbnail kecil untuk ikon kartu gedung. Kalau gagal, kartu memakai foto penuh.
            try {
                const thumb = await shrinkImage(file, THUMB_SIDE, THUMB_QUALITY);
                await fetch(`${API_URL}/api/buildings/${buildingId}/photo/thumb`, {
                    method: 'PUT',
                    headers: { ...getAuthHeaders(), 'Content-Type': 'image/jpeg' },
                    body: thumb,
                });
            } catch {
                // abaikan: thumbnail hanya optimasi
            }
            await load();
            setMsg('Photo saved.');
        } catch (err) {
            setMsg(`Failed: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            setBusy(false);
            if (fileRef.current) fileRef.current.value = '';
        }
    };

    const remove = async () => {
        if (!window.confirm(`Delete the photo of ${buildingName ?? 'this building'}?`)) return;
        setBusy(true);
        setMsg(null);
        try {
            const res = await fetch(`${API_URL}/api/buildings/${buildingId}/photo`, { method: 'DELETE', headers: getAuthHeaders() });
            if (!res.ok) throw new Error(await errorText(res));
            await load();
            setMsg('Photo deleted.');
        } catch (err) {
            setMsg(`Could not delete: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            setBusy(false);
        }
    };

    const alt = buildingName ? `Photo of ${buildingName}` : 'Building photo';

    return (
        <div className="space-y-1.5">
            <div className={`relative overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/60 ${className}`}>
                {state === 'ok' && url ? (
                    <button type="button" onClick={() => setZoom(true)} className="block h-full w-full cursor-zoom-in" title="Click to enlarge">
                        <img src={url} alt={alt} className="h-full w-full object-cover" />
                    </button>
                ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-3 text-center text-xs text-slate-500 dark:text-slate-400">
                        <span className="material-symbols-outlined text-[28px] opacity-60">
                            {state === 'loading' ? 'hourglass_empty' : state === 'error' ? 'broken_image' : 'photo_camera'}
                        </span>
                        {state === 'loading' && 'Loading photo…'}
                        {state === 'error' && 'Photo failed to load'}
                        {state === 'none' && (canEdit ? 'No photo yet. Upload one below.' : 'No building photo yet')}
                    </div>
                )}
            </div>

            {canEdit && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <input
                        ref={fileRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }}
                    />
                    <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        disabled={busy}
                        className="rounded bg-amber-500 px-2.5 py-1 font-semibold text-slate-900 disabled:opacity-50"
                    >
                        {state === 'ok' ? 'Replace photo' : 'Upload photo'}
                    </button>
                    {state === 'ok' && (
                        <button
                            type="button"
                            onClick={remove}
                            disabled={busy}
                            className="rounded border border-red-500/60 px-2.5 py-1 text-red-600 dark:text-red-300 hover:bg-red-500/10 disabled:opacity-50"
                        >
                            Delete photo
                        </button>
                    )}
                    {msg && <span className="text-slate-500 dark:text-slate-400">{msg}</span>}
                </div>
            )}

            {zoom && url && (
                <div
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4"
                    onClick={() => setZoom(false)}
                    role="dialog"
                    aria-modal="true"
                    aria-label={alt}
                >
                    <img src={url} alt={alt} className="max-h-full max-w-full rounded shadow-2xl" />
                    <button
                        type="button"
                        onClick={() => setZoom(false)}
                        className="absolute right-4 top-4 rounded-full bg-white/15 px-3 py-1 text-sm text-white hover:bg-white/25"
                    >
                        Close ✕
                    </button>
                    {buildingName && (
                        <p className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded bg-black/60 px-3 py-1 text-sm text-white">{buildingName}</p>
                    )}
                </div>
            )}
        </div>
    );
}

// ---- Thumbnail untuk kartu gedung ----

interface BuildingThumbProps {
    buildingId: string;
    // Versi foto (updatedAt). URL berversi boleh di-cache lama oleh browser.
    version: string;
    alt: string;
    className?: string;
    // Ditampilkan selama memuat atau kalau gagal (mis. ikon gedung).
    fallback: React.ReactNode;
}

export function BuildingThumb({ buildingId, version, alt, className = '', fallback }: BuildingThumbProps) {
    const [url, setUrl] = useState<string | null>(null);

    useEffect(() => {
        const ctrl = new AbortController();
        let objectUrl: string | null = null;
        fetch(`${API_URL}/api/buildings/${buildingId}/photo?size=thumb&v=${encodeURIComponent(version)}`, {
            headers: getAuthHeaders(),
            signal: ctrl.signal,
        })
            .then((res) => (res.ok ? res.blob() : null))
            .then((blob) => {
                if (!blob) return;
                objectUrl = URL.createObjectURL(blob);
                setUrl(objectUrl);
            })
            .catch(() => { /* tetap tampilkan fallback */ });
        return () => {
            ctrl.abort();
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [buildingId, version]);

    if (!url) return <>{fallback}</>;
    return <img src={url} alt={alt} className={`object-cover ${className}`} />;
}
