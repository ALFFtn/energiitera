import { useState } from 'react';
import { createBuilding, setBuildingFeeder, type GridAsset, type ZoneOption } from './api';

interface NewBuildingFormProps {
    lat: number;
    lng: number;
    zones: ZoneOption[];
    trafoOptions: GridAsset[];
    onCreated: (code: string) => void;
    onCancel: () => void;
}

const inputCls = 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-slate-900 dark:text-slate-100';

// Tambah gedung baru dari peta. Hanya ditampilkan ke admin; POST /api/buildings
// di server sudah dibatasi authorize('admin').
// Catatan: data MQTT baru tersambung ke gedung ini kalau kodenya sama dengan
// kode gedung di topik MQTT (energy/buildings/{zona}/{KODE}/...).
export function NewBuildingForm({ lat, lng, zones, trafoOptions, onCreated, onCancel }: NewBuildingFormProps) {
    const [f, setF] = useState({
        code: '',
        name: '',
        zoneId: zones[0]?.id ?? '',
        trafoId: '',
        lat: String(lat),
        lng: String(lng),
        w: '30',
        d: '20',
        rot: '0',
        fl: '3',
        fh: '4',
    });
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState<string | null>(null);

    const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        setF((prev) => ({ ...prev, [k]: e.target.value }));

    const submit = async () => {
        if (!f.code.trim() || !f.name.trim()) return setMsg('Code and name are required.');
        if (!f.zoneId) return setMsg('Choose a zone.');
        const nums = { lat: Number(f.lat), lng: Number(f.lng), w: Number(f.w), d: Number(f.d), rot: Number(f.rot), fl: Number(f.fl), fh: Number(f.fh) };
        if (Object.values(nums).some((v) => !Number.isFinite(v))) return setMsg('All sizes and coordinates must be numbers.');
        if (Math.abs(nums.lat) > 90 || Math.abs(nums.lng) > 180) return setMsg('Invalid latitude/longitude.');
        if (nums.w <= 0 || nums.d <= 0 || nums.fl <= 0 || nums.fh <= 0) return setMsg('Sizes and floor count must be above 0.');

        setBusy(true);
        setMsg(null);
        try {
            const code = f.code.trim();
            const created = await createBuilding({ zoneId: f.zoneId, code, name: f.name.trim(), mapCoordinates: nums });
            if (f.trafoId) {
                try {
                    await setBuildingFeeder(created.id, f.trafoId);
                } catch (err) {
                    // Gedung sudah tersimpan; sambungan bisa diatur ulang dari panel gedung.
                    window.alert(`Building saved, but connecting it to the transformer failed: ${err instanceof Error ? err.message : String(err)}`);
                }
            }
            onCreated(code);
        } catch (err) {
            setMsg(`Failed: ${err instanceof Error ? err.message : String(err)}`);
            setBusy(false);
        }
    };

    const numField = (k: keyof typeof f, label: string) => (
        <label className="flex flex-col gap-0.5">
            <span className="text-slate-500 dark:text-slate-400">{label}</span>
            <input type="number" step="any" value={f[k]} onChange={set(k)} className={inputCls} />
        </label>
    );

    return (
        <section className="rounded border border-amber-400 dark:border-amber-600/50 bg-amber-50/50 dark:bg-transparent p-3 text-sm space-y-2">
            <h2 className="font-semibold">Add building (admin)</h2>
            <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="flex flex-col gap-0.5">
                    <span className="text-slate-500 dark:text-slate-400">Code (same as the MQTT topic)</span>
                    <input value={f.code} onChange={set('code')} className={inputCls} placeholder="ENG-04" />
                </label>
                <label className="flex flex-col gap-0.5">
                    <span className="text-slate-500 dark:text-slate-400">Name</span>
                    <input value={f.name} onChange={set('name')} className={inputCls} placeholder="Labtek 4" />
                </label>
                <label className="flex flex-col gap-0.5 col-span-2">
                    <span className="text-slate-500 dark:text-slate-400">Zone</span>
                    <select value={f.zoneId} onChange={set('zoneId')} className={inputCls}>
                        {zones.length === 0 && <option value="">(no zones yet)</option>}
                        {zones.map((z) => (
                            <option key={z.id} value={z.id}>{z.code} — {z.name}</option>
                        ))}
                    </select>
                </label>
                <label className="flex flex-col gap-0.5 col-span-2">
                    <span className="text-slate-500 dark:text-slate-400">Supplied from transformer</span>
                    <select value={f.trafoId} onChange={set('trafoId')} className={inputCls}>
                        <option value="">— not connected —</option>
                        {trafoOptions.map((t) => (
                            <option key={t.id} value={t.id}>{t.code} — {t.name}</option>
                        ))}
                    </select>
                </label>
                {numField('lat', 'Latitude (lat)')}
                {numField('lng', 'Longitude (lng)')}
                {numField('w', 'Width w (m)')}
                {numField('d', 'Length d (m)')}
                {numField('rot', 'Rotation (°)')}
                {numField('fl', 'Floors')}
                {numField('fh', 'Height per floor (m)')}
            </div>
            <div className="flex items-center gap-2">
                <button onClick={submit} disabled={busy}
                    className="rounded bg-amber-500 px-3 py-1 text-slate-900 font-semibold disabled:opacity-50">
                    {busy ? 'Saving…' : 'Save'}
                </button>
                <button onClick={onCancel} disabled={busy} className="rounded border border-slate-300 dark:border-slate-600 px-3 py-1 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
                    Cancel
                </button>
            </div>
            {msg && <p className="text-xs text-slate-600 dark:text-slate-300">{msg}</p>}
        </section>
    );
}
