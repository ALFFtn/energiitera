import { useState } from 'react';
import { ASSET_LABEL, createAsset, deleteAsset, descendantsOf, updateAsset, type AssetKind, type GridAsset } from './api';

interface AssetFormProps {
    kind: AssetKind;
    // Semua aset; trafo bisa disuplai Sumber PLN atau trafo lain (bukan dirinya / hilirnya).
    allAssets?: GridAsset[];
    // Untuk mode ubah: aset yang ada. Untuk mode tambah: undefined.
    asset?: GridAsset;
    // Posisi awal (dari klik di peta) untuk aset baru.
    initialLat?: number;
    initialLng?: number;
    onSaved: (asset: GridAsset) => void;
    onDeleted?: (id: string) => void;
    onCancel: () => void;
}

const inputCls = 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-slate-900 dark:text-slate-100';

// Form tambah/ubah trafo atau sumber PLN. Hanya ditampilkan ke admin; server
// tetap menolak (403) kalau yang memanggil bukan admin.
export function AssetForm({ kind, allAssets = [], asset, initialLat, initialLng, onSaved, onDeleted, onCancel }: AssetFormProps) {
    const plnOptions = allAssets.filter((a) => a.kind === 'pln');
    // Trafo hilir tidak boleh jadi sumber (membuat putaran); server juga menolaknya.
    const blocked = asset ? descendantsOf(asset.id, allAssets) : new Set<string>();
    const trafoOptions = allAssets.filter((a) => a.kind === 'trafo' && a.id !== asset?.id && !blocked.has(a.id));
    const [f, setF] = useState({
        code: asset?.code ?? '',
        name: asset?.name ?? '',
        lat: String(asset?.lat ?? initialLat ?? ''),
        lng: String(asset?.lng ?? initialLng ?? ''),
        capacityKva: asset?.capacityKva != null ? String(asset.capacityKva) : '',
        voltage: asset?.voltage ?? (kind === 'pln' ? '20 kV' : '20/0,4 kV'),
        notes: asset?.notes ?? '',
        // Trafo baru langsung diarahkan ke PLN pertama kalau hanya ada satu.
        parentId: asset ? (asset.parentId ?? '') : (plnOptions.length === 1 ? plnOptions[0].id : ''),
    });
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState<string | null>(null);

    const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
        setF((prev) => ({ ...prev, [k]: e.target.value }));

    const submit = async () => {
        const lat = Number(f.lat);
        const lng = Number(f.lng);
        if (!f.code.trim() || !f.name.trim()) return setMsg('Code and name are required.');
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
            return setMsg('Invalid latitude/longitude.');
        }
        let capacityKva: number | null = null;
        if (f.capacityKva.trim()) {
            capacityKva = Number(f.capacityKva);
            if (!Number.isInteger(capacityKva) || capacityKva <= 0) return setMsg('Capacity must be a whole number above 0.');
        }
        const body = {
            kind,
            code: f.code.trim(),
            name: f.name.trim(),
            lat,
            lng,
            capacityKva,
            voltage: f.voltage.trim() || null,
            notes: f.notes.trim() || null,
            parentId: kind === 'trafo' ? (f.parentId || null) : null,
        };
        setBusy(true);
        setMsg(null);
        try {
            const saved = asset ? await updateAsset(asset.id, body) : await createAsset(body);
            onSaved(saved);
            setMsg('Saved.');
        } catch (err) {
            setMsg(`Failed: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            setBusy(false);
        }
    };

    const remove = async () => {
        if (!asset || !onDeleted) return;
        if (!window.confirm(`Delete ${ASSET_LABEL[kind]} ${asset.code}?`)) return;
        setBusy(true);
        setMsg(null);
        try {
            await deleteAsset(asset.id);
            onDeleted(asset.id);
        } catch (err) {
            setMsg(`Could not delete: ${err instanceof Error ? err.message : String(err)}`);
            setBusy(false);
        }
    };

    return (
        <section className="rounded border border-amber-400 dark:border-amber-600/50 bg-amber-50/50 dark:bg-transparent p-3 text-sm space-y-2">
            <h2 className="font-semibold">
                {asset ? `Edit ${ASSET_LABEL[kind]}` : `Add ${ASSET_LABEL[kind]}`} (admin)
            </h2>
            <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="flex flex-col gap-0.5">
                    <span className="text-slate-500 dark:text-slate-400">Code</span>
                    <input value={f.code} onChange={set('code')} className={inputCls} placeholder={kind === 'pln' ? 'PLN-1' : 'T1'} />
                </label>
                <label className="flex flex-col gap-0.5">
                    <span className="text-slate-500 dark:text-slate-400">Name</span>
                    <input value={f.name} onChange={set('name')} className={inputCls} />
                </label>
                <label className="flex flex-col gap-0.5">
                    <span className="text-slate-500 dark:text-slate-400">Latitude (lat)</span>
                    <input type="number" step="any" value={f.lat} onChange={set('lat')} className={inputCls} />
                </label>
                <label className="flex flex-col gap-0.5">
                    <span className="text-slate-500 dark:text-slate-400">Longitude (lng)</span>
                    <input type="number" step="any" value={f.lng} onChange={set('lng')} className={inputCls} />
                </label>
                <label className="flex flex-col gap-0.5">
                    <span className="text-slate-500 dark:text-slate-400">Voltage</span>
                    <input value={f.voltage} onChange={set('voltage')} className={inputCls} />
                </label>
                <label className="flex flex-col gap-0.5">
                    <span className="text-slate-500 dark:text-slate-400">Capacity (kVA)</span>
                    <input type="number" step="1" value={f.capacityKva} onChange={set('capacityKva')} className={inputCls}
                        placeholder={kind === 'trafo' ? 'e.g. 630' : 'optional'} />
                </label>
                {kind === 'trafo' && (
                    <label className="flex flex-col gap-0.5 col-span-2">
                        <span className="text-slate-500 dark:text-slate-400">Supplied from (PLN supply or another transformer)</span>
                        <select value={f.parentId} onChange={set('parentId')} className={inputCls}>
                            <option value="">— not connected —</option>
                            {plnOptions.length > 0 && (
                                <optgroup label="PLN supply">
                                    {plnOptions.map((p) => (
                                        <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                                    ))}
                                </optgroup>
                            )}
                            {trafoOptions.length > 0 && (
                                <optgroup label="Other transformers">
                                    {trafoOptions.map((p) => (
                                        <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                                    ))}
                                </optgroup>
                            )}
                        </select>
                        {plnOptions.length === 0 && trafoOptions.length === 0 && (
                            <span className="text-slate-500">No PLN supply yet. Add one first with "+ PLN Supply".</span>
                        )}
                        {asset && f.parentId !== (asset.parentId ?? '') && (
                            <span className="text-slate-500">Changing the source resets the old cable bends to a straight line.</span>
                        )}
                    </label>
                )}
                <label className="flex flex-col gap-0.5 col-span-2">
                    <span className="text-slate-500 dark:text-slate-400">Notes</span>
                    <textarea value={f.notes} onChange={set('notes')} rows={2} className={inputCls} />
                </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <button onClick={submit} disabled={busy}
                    className="rounded bg-amber-500 px-3 py-1 text-slate-900 font-semibold disabled:opacity-50">
                    {busy ? 'Saving…' : 'Save'}
                </button>
                <button onClick={onCancel} disabled={busy} className="rounded border border-slate-300 dark:border-slate-600 px-3 py-1 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
                    {asset ? 'Close' : 'Cancel'}
                </button>
                {asset && onDeleted && (
                    <button onClick={remove} disabled={busy}
                        className="ml-auto rounded border border-red-500/60 px-3 py-1 text-red-600 dark:text-red-300 hover:bg-red-500/10">
                        Delete
                    </button>
                )}
            </div>
            {msg && <p className="text-xs text-slate-600 dark:text-slate-300">{msg}</p>}
        </section>
    );
}
