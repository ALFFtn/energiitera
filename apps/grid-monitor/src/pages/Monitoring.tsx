import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MonitoringHeader } from '../components/monitoring/MonitoringHeader';
import { MonitoringSidebar } from '../components/monitoring/MonitoringSidebar';
import { BuildingGrid } from '../components/monitoring/BuildingGrid';
import { AddBuildingModal } from '../components/monitoring/AddBuildingModal';
import { useAuth } from '../components/common/AuthGuard';
import { API_URL } from '../config/api';
import { toWIBDateTimeLocalValue, parseWIBDateTimeLocal } from '../config/datetime';

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

export function Monitoring() {
    const { isAdmin } = useAuth();
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [refreshKey, setRefreshKey] = useState(0);
    const [selectedZone, setSelectedZone] = useState<string | null>(null);
    const [isExportOpen, setIsExportOpen] = useState(false);
    const [exportChoice, setExportChoice] = useState('today');
    const [isExporting, setIsExporting] = useState(false);

    // Pilihan: "Hari ini" + tiap bulan dari Januari s.d. bulan berjalan (WIB).
    const nowWIB = toWIBDateTimeLocalValue(new Date()); // YYYY-MM-DDTHH:mm
    const curYear = Number(nowWIB.slice(0, 4));
    const curMonth = Number(nowWIB.slice(5, 7)); // 1-12

    const handleExport = async () => {
        setIsExporting(true);
        try {
            let start: string;
            let end: string;
            if (exportChoice === 'today') {
                start = `${nowWIB.slice(0, 10)}T00:00`;
                end = nowWIB;
            } else {
                const m = Number(exportChoice); // 1-12
                start = `${curYear}-${String(m).padStart(2, '0')}-01T00:00`;
                end = m === curMonth
                    ? nowWIB
                    : `${curYear}-${String(m + 1).padStart(2, '0')}-01T00:00`;
            }
            const params = new URLSearchParams({
                startDate: parseWIBDateTimeLocal(start).toISOString(),
                endDate: parseWIBDateTimeLocal(end).toISOString(),
            });
            const res = await fetch(`${API_URL}/api/buildings/export/xlsx?${params}`, {
                headers: { Authorization: `Bearer ${localStorage.getItem('accessToken')}` },
            });
            if (!res.ok) throw new Error(String(res.status));
            const url = URL.createObjectURL(await res.blob());
            const a = document.createElement('a');
            a.href = url;
            a.download = exportChoice === 'today'
                ? `buildings-${start.slice(0, 10)}.xlsx`
                : `buildings-${curYear}-${String(exportChoice).padStart(2, '0')}.xlsx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            setIsExportOpen(false);
        } catch {
            alert('Export gagal. Coba lagi.');
        } finally {
            setIsExporting(false);
        }
    };

    const handleBuildingCreated = (building: { id: string; name: string }) => {
        console.log('Building created:', building);
        // Show success notification
        alert(`Building "${building.name}" created successfully!`);
        // Refresh building grid
        setRefreshKey(prev => prev + 1);
    };

    const handleZoneSelect = (zoneCode: string | null) => {
        setSelectedZone(zoneCode);
    };

    return (
        <div className="bg-background-light dark:bg-background-dark font-display text-slate-900 dark:text-white overflow-hidden h-screen flex flex-col">
            <MonitoringHeader />
            <div className="flex flex-1 overflow-hidden">
                <MonitoringSidebar
                    selectedZone={selectedZone}
                    onZoneSelect={handleZoneSelect}
                />
                <main className="flex-1 overflow-y-auto bg-background-light dark:bg-background-dark p-4 md:p-8">
                    <div className="max-w-7xl mx-auto flex flex-col gap-6">
                        {/* Breadcrumbs */}
                        <nav className="flex items-center text-sm text-slate-500 dark:text-slate-400">
                            <Link className="hover:text-primary transition-colors" to="/monitoring">Monitoring</Link>
                            <span className="material-symbols-outlined text-base mx-2">chevron_right</span>
                            <span className="text-slate-900 dark:text-white font-medium">Buildings</span>
                            {selectedZone && (
                                <>
                                    <span className="material-symbols-outlined text-base mx-2">chevron_right</span>
                                    <span className="text-slate-900 dark:text-white font-medium">Zone {selectedZone}</span>
                                </>
                            )}
                        </nav>

                        {/* Page Header */}
                        <div className="flex flex-col gap-4">
                            <div>
                                <h1 className="text-2xl md:text-3xl lg:text-4xl font-black tracking-tight text-slate-900 dark:text-white mb-2">
                                    {selectedZone ? `Zone ${selectedZone}` : 'Campus Buildings'}
                                </h1>
                                <div className="flex flex-wrap items-center gap-2 md:gap-4 text-sm">
                                    <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-green-500/10 text-green-600 dark:text-green-400 font-medium border border-green-500/20 text-xs">
                                        <span className="size-1.5 rounded-full bg-green-500"></span>
                                        <span className="hidden sm:inline">All Systems</span> Operational
                                    </span>
                                    <span className="text-slate-500 dark:text-[#9ca6ba] text-xs">Live</span>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 md:gap-3">
                                {/* Mobile: Icon only buttons */}
                                <button
                                    onClick={() => setIsExportOpen(true)}
                                    className="flex items-center justify-center h-9 md:h-10 px-3 md:px-4 rounded-lg border border-slate-200 dark:border-surface-dark-lighter bg-white dark:bg-surface-dark text-slate-700 dark:text-white hover:bg-slate-50 dark:hover:bg-surface-dark-lighter font-medium text-sm transition-colors">
                                    <span className="material-symbols-outlined text-[18px] md:text-[20px]">download</span>
                                    <span className="hidden sm:inline ml-2">Export</span>
                                </button>
                                {isAdmin && (
                                    <button
                                        onClick={() => setIsAddModalOpen(true)}
                                        className="flex items-center justify-center h-9 md:h-10 px-3 md:px-4 rounded-lg bg-primary text-white hover:bg-blue-600 font-medium text-sm transition-colors shadow-lg shadow-primary/25"
                                    >
                                        <span className="material-symbols-outlined text-[18px] md:text-[20px]">add</span>
                                        <span className="hidden sm:inline ml-2">Add Building</span>
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Main Content */}
                        <BuildingGrid key={refreshKey} selectedZone={selectedZone} />

                        <footer className="mt-12 mb-6 text-center text-xs text-slate-400 dark:text-slate-600">
                            <p>© 2024 PowerGrid OS. All systems nominal.</p>
                        </footer>
                    </div>
                </main>
            </div>

            {/* Add Building Modal */}
            <AddBuildingModal
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                onSuccess={handleBuildingCreated}
            />
            {isExportOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => !isExporting && setIsExportOpen(false)}>
                    <div className="w-full max-w-sm rounded-xl bg-white dark:bg-surface-dark p-5 shadow-xl" onClick={e => e.stopPropagation()}>
                        <h3 className="font-semibold text-slate-900 dark:text-white">Export Data Gedung</h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">File Excel (.xlsx), satu sheet per gedung, data per 5 menit.</p>
                        <select
                            value={exportChoice}
                            onChange={e => setExportChoice(e.target.value)}
                            className="mt-4 w-full rounded-lg border border-slate-200 dark:border-surface-dark-lighter bg-white dark:bg-surface-dark px-3 py-2 text-sm text-slate-900 dark:text-white"
                        >
                            <option value="today">Hari ini</option>
                            {MONTHS.slice(0, curMonth).map((name, i) => (
                                <option key={i} value={i + 1}>{name} {curYear}</option>
                            ))}
                        </select>
                        <div className="mt-5 flex justify-end gap-2">
                            <button disabled={isExporting} onClick={() => setIsExportOpen(false)} className="h-9 px-4 rounded-lg border border-slate-200 dark:border-surface-dark-lighter text-sm text-slate-700 dark:text-white">Batal</button>
                            <button disabled={isExporting} onClick={handleExport} className="h-9 px-4 rounded-lg bg-primary text-white text-sm font-medium disabled:opacity-60">
                                {isExporting ? 'Menyiapkan...' : 'Download'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
