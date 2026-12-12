/* eslint-disable @typescript-eslint/no-explicit-any -- CesiumJS dimuat dari CDN (window.Cesium) tanpa paket tipe */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { io, type Socket } from 'socket.io-client';
import { API_URL, SOCKET_URL, getAuthHeaders } from '../config/api';
import { formatTimeWIB } from '../config/datetime';
import { useAuth } from '../components/common/AuthGuard';
import { MonitoringHeader } from '../components/monitoring/MonitoringHeader';
import { AssetForm } from '../components/livemap/AssetForm';
import { NewBuildingForm } from '../components/livemap/NewBuildingForm';
import { BuildingPhoto } from '../components/building/BuildingPhoto';
import {
    ASSET_LABEL, fetchAssets, parseRoute, setAssetRoute, setBuildingFeeder, setBuildingRoute,
    type AssetKind, type BuildingInfo, type GridAsset, type LiveSnapshot, type RoutePoint, type ZoneOption,
} from '../components/livemap/api';
import {
    DEMO_ASSETS, DEMO_BUILDINGS, createDemoLiveSnapshots, stepDemoLiveSnapshots,
} from '../components/livemap/demoData';
import { DemoHeader } from '../components/common/DemoHeader';

// Yang sedang ditaruh admin di peta (klik peta untuk menentukan posisi).
type PlaceKind = 'building' | AssetKind;
const PLACE_LABEL: Record<PlaceKind, string> = { building: 'Building', ...ASSET_LABEL };
// Warna titik aset di peta (CSS, dipakai juga di legenda).
const ASSET_COLOR: Record<AssetKind, string> = { pln: '#ef4444', trafo: '#facc15' };
// Warna kabel: PLN/trafo -> trafo (tegangan menengah) dan trafo -> gedung (tegangan rendah).
const LINK_COLOR = { mv: '#f87171', lv: '#fde047' } as const;
const CABLE_HEIGHT = 2; // m di atas permukaan
const HANDLE_HEIGHT = 3;

// Satu kabel di peta. Topologi radial, jadi kabel "milik" ujung hilirnya:
// mv:<id trafo> (hulu = parentId trafo itu), lv:<id gedung> (hulu = feederAssetId).
interface Cable {
    id: string;
    kind: 'mv' | 'lv';
    owner: { type: 'asset' | 'building'; id: string };
    fromLabel: string;
    toLabel: string;
    from: { lat: number; lng: number };
    to: { lat: number; lng: number };
    route: RoutePoint[]; // titik belokan (tanpa ujung)
    energized: boolean;
}

// Geometri kabel yang sedang dipakai Cesium (dibaca CallbackProperty + animasi aliran).
interface CablePath {
    pts: any[]; // Cesium.Cartesian3
    cum: number[]; // jarak kumulatif (m) per titik
    length: number;
}

// Titik-titik animasi aliran per kabel.
interface FlowLink {
    energized: boolean;
    dots: any[]; // Cesium.PointPrimitive
}

// Titik lengkap kabel: ujung hulu, belokan, ujung hilir ([lng, lat]).
const cableLngLats = (c: Pick<Cable, 'from' | 'to' | 'route'>): RoutePoint[] =>
    [[c.from.lng, c.from.lat], ...c.route, [c.to.lng, c.to.lat]];

function buildPath(Cesium: any, lls: RoutePoint[]): CablePath {
    const pts = lls.map(([lng, lat]) => Cesium.Cartesian3.fromDegrees(lng, lat, CABLE_HEIGHT));
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Cesium.Cartesian3.distance(pts[i - 1], pts[i]));
    return { pts, cum, length: cum[cum.length - 1] };
}

// Panjang kabel (m) tanpa Cesium, untuk panel.
function routeLengthM(lls: RoutePoint[]): number {
    let m = 0;
    for (let i = 1; i < lls.length; i++) {
        const [x1, y1] = lls[i - 1];
        const [x2, y2] = lls[i];
        const kx = 111320 * Math.cos((((y1 + y2) / 2) * Math.PI) / 180);
        m += Math.hypot((x2 - x1) * kx, (y2 - y1) * 111320);
    }
    return m;
}

// Beban (kW) hasil penjumlahan daya gedung yang tersambung dan sedang online.
interface AssetLoad {
    kw: number;
    onlineBuildings: number;
    totalBuildings: number;
}

// Field yang bisa diatur admin: kunci, label.
const FIELDS: [string, string][] = [
    ['lat', 'Latitude (lat)'],
    ['lng', 'Longitude (lng)'],
    ['w', 'Width w (m)'],
    ['d', 'Length d (m)'],
    ['rot', 'Rotation (°)'],
    ['fl', 'Floors'],
    ['fh', 'Height per floor (m)'],
];

// mapCoordinates sebagai objek mentah (termasuk field lama x/y yang tidak boleh hilang).
function rawCoords(b: BuildingInfo): Record<string, any> {
    let c: any = b.mapCoordinates;
    if (typeof c === 'string') {
        try { c = JSON.parse(c); } catch { c = null; }
    }
    return c && typeof c === 'object' ? c : {};
}

// Live map jaringan listrik ITERA: data gedung dari MQTT asli (bukan simulasi).
// Peta memakai CesiumJS (CDN) seperti di prototipe itera-digital-twin.

const CESIUM_VERSION = '1.124.0';
const CESIUM_BASE = `https://cdn.jsdelivr.net/npm/cesium@${CESIUM_VERSION}/Build/Cesium/`;
const ESRI_IMAGERY = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

// Pusat kampus ITERA (Lampung Selatan) untuk tampilan awal.
const CAMPUS_CENTER = { lng: 105.3135, lat: -5.3580, height: 2600 };

type LiveMap = Map<string, LiveSnapshot>;

const keyOf = (code: string) => code.toLowerCase();

// Ukuran kotak gedung (meter) ikut dari mapCoordinates bila diisi:
// { lat, lng, w, d, rot, fl, fh }. Default: 30 x 20 m, 3 lantai x 4 m.
interface BoxGeo { lat: number; lng: number; w: number; d: number; rot: number; height: number }

function coordsOf(b: BuildingInfo): BoxGeo | null {
    // MariaDB menyimpan kolom JSON sebagai teks, jadi API bisa mengirim string.
    let c: { lat?: number; lng?: number; lon?: number; w?: number; d?: number; rot?: number; fl?: number; fh?: number } | string | null = b.mapCoordinates;
    if (typeof c === 'string') {
        try { c = JSON.parse(c); } catch { return null; }
    }
    if (!c || typeof c !== 'object') return null;
    const lng = c.lng ?? c.lon;
    if (typeof c.lat !== 'number' || typeof lng !== 'number') return null;
    const num = (v: number | undefined, def: number) => (typeof v === 'number' && Number.isFinite(v) ? v : def);
    return {
        lat: c.lat,
        lng,
        w: num(c.w, 30),
        d: num(c.d, 20),
        rot: num(c.rot, 0),
        height: Math.max(1, num(c.fl, 3) * num(c.fh, 4)),
    };
}

// Empat sudut kotak (lng, lat) dalam derajat, diputar sebesar rot.
function footprintDegrees(g: BoxGeo): number[] {
    const mLat = 111320;
    const mLng = 111320 * Math.cos((g.lat * Math.PI) / 180);
    const r = (g.rot * Math.PI) / 180;
    const corners: [number, number][] = [[-g.w / 2, -g.d / 2], [g.w / 2, -g.d / 2], [g.w / 2, g.d / 2], [-g.w / 2, g.d / 2]];
    return corners.flatMap(([x, y]) => {
        const xr = x * Math.cos(r) - y * Math.sin(r);
        const yr = x * Math.sin(r) + y * Math.cos(r);
        return [g.lng + xr / mLng, g.lat + yr / mLat];
    });
}

function fmtKw(v: number | null): string {
    return v === null ? '—' : `${v.toFixed(1)} kW`;
}

function fmtTime(iso: string): string {
    return formatTimeWIB(new Date(iso), { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

// Muat CesiumJS sekali saja.
let cesiumPromise: Promise<any> | null = null;
function loadCesium(): Promise<any> {
    if (cesiumPromise) return cesiumPromise;
    cesiumPromise = new Promise((resolve, reject) => {
        const w = window as any;
        if (w.Cesium) return resolve(w.Cesium);

        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = `${CESIUM_BASE}Widgets/widgets.css`;
        document.head.appendChild(link);

        w.CESIUM_BASE_URL = CESIUM_BASE;
        const script = document.createElement('script');
        script.src = `${CESIUM_BASE}Cesium.js`;
        script.async = true;
        script.onload = () => resolve(w.Cesium);
        script.onerror = () => {
            cesiumPromise = null;
            reject(new Error('Failed to load CesiumJS from the CDN'));
        };
        document.head.appendChild(script);
    });
    return cesiumPromise;
}

export function LiveMap({ demo = false }: { demo?: boolean } = {}) {
    const containerRef = useRef<HTMLDivElement>(null);
    const asideRef = useRef<HTMLElement>(null);
    const viewerRef = useRef<any>(null);
    const [viewerReady, setViewerReady] = useState(false);
    const entitiesRef = useRef<Map<string, any>>(new Map());
    const statusRef = useRef<Map<string, 'none' | 'online' | 'stale'>>(new Map());

    const [buildings, setBuildings] = useState<BuildingInfo[]>([]);
    const [live, setLive] = useState<LiveMap>(new Map());
    const [selected, setSelected] = useState<string | null>(null);
    const [socketOk, setSocketOk] = useState(false);
    const [mapError, setMapError] = useState<string | null>(null);
    const [lastUpdate, setLastUpdate] = useState<string | null>(null);
    const { isAdmin: authIsAdmin } = useAuth();
    const isAdmin = !demo && authIsAdmin;
    const [draft, setDraft] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    const [saveMsg, setSaveMsg] = useState<string | null>(null);
    const sigRef = useRef<Map<string, string>>(new Map());

    // Aset jaringan (trafo, sumber PLN) + mode tambah dari peta (khusus admin).
    const [assets, setAssets] = useState<GridAsset[]>([]);
    const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
    const [placing, setPlacing] = useState<PlaceKind | null>(null);
    const placingRef = useRef<PlaceKind | null>(null);
    const [newItem, setNewItem] = useState<{ kind: PlaceKind; lat: number; lng: number } | null>(null);
    const assetEntitiesRef = useRef<Map<string, any>>(new Map());
    // Kabel (polyline) + animasi aliran + edit jalur (khusus admin).
    const linkEntitiesRef = useRef<Map<string, any>>(new Map());
    const pathsRef = useRef<Map<string, CablePath>>(new Map());
    const flowLinksRef = useRef<Map<string, FlowLink>>(new Map());
    const flowDotsRef = useRef<any>(null); // Cesium.PointPrimitiveCollection
    const cablesRef = useRef<Map<string, Cable>>(new Map());
    const [selectedCableId, setSelectedCableId] = useState<string | null>(null);
    const selCableRef = useRef<string | null>(null);
    const adminRef = useRef(false);
    const handlesRef = useRef<any[]>([]);
    // Belokan yang sedang diseret: rute salinan, indeks titik, dan entity handle-nya.
    const dragRef = useRef<{ cableId: string; route: RoutePoint[]; idx: number; ent: any } | null>(null);
    const commitRouteRef = useRef<(cableId: string, route: RoutePoint[]) => void>(() => {});
    const [cableMsg, setCableMsg] = useState<string | null>(null);
    const [feederDraft, setFeederDraft] = useState('');
    const [feederMsg, setFeederMsg] = useState<string | null>(null);
    const [feederBusy, setFeederBusy] = useState(false);

    useEffect(() => { placingRef.current = placing; }, [placing]);
    useEffect(() => { selCableRef.current = selectedCableId; setCableMsg(null); }, [selectedCableId]);
    useEffect(() => { adminRef.current = isAdmin; }, [isAdmin]);
    // Ganti item yang dilihat (atau kembali ke daftar): sidebar mulai dari atas lagi.
    useEffect(() => { asideRef.current?.scrollTo({ top: 0 }); }, [selected, selectedAssetId, selectedCableId, newItem]);

    // Beban tiap trafo = daya gedung online yang disuplainya + beban trafo hilirnya
    // (trafo bisa disuplai trafo lain); beban PLN = jumlah trafo yang disuplainya.
    // (kW dari MQTT; persentase terhadap kVA mengasumsikan faktor daya ≈ 1.)
    const loads = useMemo(() => {
        const zero = (): AssetLoad => ({ kw: 0, onlineBuildings: 0, totalBuildings: 0 });
        const direct = new Map<string, AssetLoad>();
        for (const b of buildings) {
            if (!b.feederAssetId) continue;
            const cur = direct.get(b.feederAssetId) ?? zero();
            cur.totalBuildings++;
            const s = live.get(keyOf(b.code));
            if (s?.online) {
                cur.onlineBuildings++;
                cur.kw += s.powerKw ?? 0;
            }
            direct.set(b.feederAssetId, cur);
        }
        const children = new Map<string, string[]>();
        for (const a of assets) {
            if (a.parentId) children.set(a.parentId, [...(children.get(a.parentId) ?? []), a.id]);
        }
        const result = new Map<string, AssetLoad>();
        const visit = (id: string, path: Set<string>): AssetLoad => {
            const done = result.get(id);
            if (done) return done;
            if (path.has(id)) return zero(); // pengaman data berputar (server sudah mencegahnya)
            path.add(id);
            const cur = { ...(direct.get(id) ?? zero()) };
            for (const c of children.get(id) ?? []) {
                const t = visit(c, path);
                cur.kw += t.kw;
                cur.onlineBuildings += t.onlineBuildings;
                cur.totalBuildings += t.totalBuildings;
            }
            path.delete(id);
            result.set(id, cur);
            return cur;
        };
        for (const a of assets) visit(a.id, new Set());
        return result;
    }, [assets, buildings, live]);

    // Daftar kabel dari topologi. Kabel bertegangan (animasi aliran) kalau ada gedung
    // online di hilirnya.
    const cables = useMemo(() => {
        const byId = new Map(assets.map((a) => [a.id, a]));
        const list: Cable[] = [];
        for (const a of assets) {
            if (a.kind !== 'trafo' || !a.parentId) continue;
            const src = byId.get(a.parentId);
            if (!src) continue;
            list.push({
                id: `mv:${a.id}`, kind: 'mv', owner: { type: 'asset', id: a.id },
                fromLabel: src.code, toLabel: a.code,
                from: { lat: src.lat, lng: src.lng }, to: { lat: a.lat, lng: a.lng },
                route: parseRoute(a.parentRoute),
                energized: (loads.get(a.id)?.onlineBuildings ?? 0) > 0,
            });
        }
        for (const b of buildings) {
            if (!b.feederAssetId) continue;
            const trafo = byId.get(b.feederAssetId);
            const g = coordsOf(b);
            if (!trafo || !g) continue;
            list.push({
                id: `lv:${b.id}`, kind: 'lv', owner: { type: 'building', id: b.id },
                fromLabel: trafo.code, toLabel: b.name,
                from: { lat: trafo.lat, lng: trafo.lng }, to: { lat: g.lat, lng: g.lng },
                route: parseRoute(b.feederRoute),
                energized: !!live.get(keyOf(b.code))?.online,
            });
        }
        return list;
    }, [assets, buildings, live, loads]);

    const assetLabel = useCallback((a: GridAsset) => {
        const load = loads.get(a.id);
        const parts = [a.code];
        if (a.kind === 'trafo' && a.capacityKva) parts.push(`${a.capacityKva} kVA`);
        if (load && load.totalBuildings > 0) parts.push(`${load.kw.toFixed(1)} kW`);
        return parts.join(' · ');
    }, [loads]);

    const loadBuildings = useCallback(async () => {
        const res = await fetch(`${API_URL}/api/buildings`, { headers: getAuthHeaders() });
        const json = await res.json();
        if (json.success) setBuildings(json.data as BuildingInfo[]);
    }, []);

    const loadAssets = useCallback(async () => {
        setAssets(await fetchAssets());
    }, []);

    // Memilih gedung, aset, dan kabel saling meniadakan; panel kanan hanya menampilkan satu.
    const selectBuilding = (code: string | null) => {
        setSelected(code);
        if (code) { setSelectedAssetId(null); setSelectedCableId(null); }
    };
    const selectAsset = (id: string | null) => {
        setSelectedAssetId(id);
        if (id) { setSelected(null); setSelectedCableId(null); }
    };
    const selectCable = (id: string | null) => {
        setSelectedCableId(id);
        if (id) { setSelected(null); setSelectedAssetId(null); }
    };

    // 1. Ambil daftar gedung + aset + snapshot awal, lalu refresh berkala sebagai cadangan socket.
    // Di mode demo, gunakan data simulasi lokal tanpa API/socket.
    useEffect(() => {
        if (demo) {
            setBuildings(DEMO_BUILDINGS);
            setAssets(DEMO_ASSETS);
            setLive(createDemoLiveSnapshots());
            setLastUpdate(new Date().toISOString());
            setSocketOk(true);
            const timer = window.setInterval(() => {
                setLive((prev) => stepDemoLiveSnapshots(prev));
                setLastUpdate(new Date().toISOString());
            }, 3000);
            return () => window.clearInterval(timer);
        }

        let cancelled = false;

        const loadLive = async () => {
            const res = await fetch(`${API_URL}/api/live/buildings`, { headers: getAuthHeaders() });
            const json = await res.json();
            if (cancelled || !json.success) return;
            const next: LiveMap = new Map();
            for (const snap of json.data as LiveSnapshot[]) next.set(keyOf(snap.buildingCode), snap);
            setLive(next);
            setLastUpdate(json.generatedAt);
        };

        loadBuildings().catch(() => {});
        loadAssets().catch(() => {});
        loadLive().catch(() => {});
        const timer = window.setInterval(() => loadLive().catch(() => {}), 15000);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
        };
    }, [demo, loadBuildings, loadAssets]);

    // 2. Update realtime dari socket (event sensor:parameter yang berasal dari MQTT).
    useEffect(() => {
        if (demo) return;
        const socket: Socket = io(SOCKET_URL, { transports: ['websocket', 'polling'] });
        socket.on('connect', () => setSocketOk(true));
        socket.on('disconnect', () => setSocketOk(false));
        socket.on('sensor:parameter', (p: {
            buildingCode: string; sensorId: string; parameter: string; value: number; unit: string; timestamp: string;
        }) => {
            setLive((prev) => {
                const next = new Map(prev);
                const k = keyOf(p.buildingCode);
                const cur: LiveSnapshot = next.get(k) ?? {
                    zoneCode: '', buildingCode: p.buildingCode, online: true,
                    lastSeen: p.timestamp, powerKw: null, sensors: {},
                };
                const sensors = { ...cur.sensors, [p.sensorId]: { ...(cur.sensors[p.sensorId] ?? {}) } };
                sensors[p.sensorId][p.parameter] = { value: p.value, unit: p.unit, ts: p.timestamp };

                let powerKw = 0;
                let hasPower = false;
                for (const params of Object.values(sensors)) {
                    const pw = params.power;
                    if (pw && Number.isFinite(pw.value)) { powerKw += pw.value; hasPower = true; }
                }
                next.set(k, {
                    ...cur, sensors, online: true, lastSeen: p.timestamp,
                    powerKw: hasPower ? Number(powerKw.toFixed(3)) : null,
                });
                return next;
            });
            setLastUpdate(p.timestamp);
        });
        return () => { socket.disconnect(); };
    }, [demo]);

    // 3. Inisialisasi peta Cesium sekali.
    useEffect(() => {
        let destroyed = false;
        let viewer: any = null;
        const buildingEntities = entitiesRef.current;
        const assetEntities = assetEntitiesRef.current;
        const linkEntities = linkEntitiesRef.current;
        const flowLinks = flowLinksRef.current;
        const paths = pathsRef.current;
        const sigs = sigRef.current;
        let editHandler: any = null;

        loadCesium()
            .then((Cesium) => {
                if (destroyed || !containerRef.current) return;
                viewer = new Cesium.Viewer(containerRef.current, {
                    // Tanpa terrain (permukaan = elipsoid), seperti di itera-digital-twin.
                    // Default Cesium memakai World Terrain (Ion) yang membuat kotak gedung
                    // terkubur di bawah permukaan tanah.
                    terrainProvider: new Cesium.EllipsoidTerrainProvider(),
                    baseLayer: false,
                    baseLayerPicker: false,
                    geocoder: false,
                    homeButton: false,
                    sceneModePicker: false,
                    navigationHelpButton: false,
                    animation: false,
                    timeline: false,
                    fullscreenButton: false,
                    infoBox: false,
                    selectionIndicator: false,
                });
                viewer.imageryLayers.addImageryProvider(
                    new Cesium.UrlTemplateImageryProvider({
                        url: ESRI_IMAGERY,
                        maximumLevel: 19,
                        // Tile Esri berbasis Web Mercator; default Cesium (geografis) membuat citra
                        // tidak sejajar dengan koordinat lat/lng.
                        tilingScheme: new Cesium.WebMercatorTilingScheme(),
                    })
                );
                if (demo) {
                    viewer.camera.flyToBoundingSphere(
                        new Cesium.BoundingSphere(Cesium.Cartesian3.fromDegrees(105.3132, -5.3583, 0), 280),
                        { offset: new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-45), 950), duration: 0 }
                    );
                } else {
                    viewer.camera.setView({
                        destination: Cesium.Cartesian3.fromDegrees(CAMPUS_CENTER.lng, CAMPUS_CENTER.lat, CAMPUS_CENTER.height),
                    });
                }

                // Animasi aliran: titik putih bergerak dari sumber ke beban di kabel yang
                // gedung ujungnya sedang online (seperti flowFrame() di itera-digital-twin).
                // PointPrimitive diperbarui langsung tiap frame, tanpa membangun ulang geometri.
                const dots = viewer.scene.primitives.add(new Cesium.PointPrimitiveCollection());
                flowDotsRef.current = dots;
                const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
                const SPEED = 15; // m/detik (visual saja)
                const SPACING = 25; // m antar titik
                const tmp = new Cesium.Cartesian3();
                viewer.scene.preRender.addEventListener(() => {
                    const t = performance.now() / 1000;
                    for (const [id, link] of flowLinks) {
                        const path = paths.get(id);
                        const L = path?.length ?? 0;
                        const want = path && link.energized && !reduced && L > 1
                            ? Math.max(1, Math.ceil(L / SPACING))
                            : 0;
                        while (link.dots.length < want) {
                            link.dots.push(dots.add({
                                pixelSize: 5,
                                color: Cesium.Color.WHITE,
                                disableDepthTestDistance: Number.POSITIVE_INFINITY,
                                position: path!.pts[0],
                            }));
                        }
                        while (link.dots.length > want) dots.remove(link.dots.pop());
                        if (!want || !path) continue;
                        // Titik bergerak dari hulu ke hilir mengikuti belokan kabel.
                        for (let k = 0; k < want; k++) {
                            const d = (t * SPEED + (k * L) / want) % L;
                            let i = 1;
                            while (i < path.cum.length - 1 && path.cum[i] < d) i++;
                            const seg = path.cum[i] - path.cum[i - 1] || 1;
                            const u = Math.min(1, Math.max(0, (d - path.cum[i - 1]) / seg));
                            Cesium.Cartesian3.lerp(path.pts[i - 1], path.pts[i], u, tmp);
                            link.dots[k].position = tmp;
                        }
                    }
                });

                // ---- Edit jalur kabel (admin), seperti mode edit di itera-digital-twin ----
                // Titik putih = belokan (seret untuk menggeser; klik kanan / klik dua kali untuk hapus).
                // Titik transparan di tengah ruas = seret untuk menambah belokan baru.
                const scene = viewer.scene;
                const groundAt = (pos: any): RoutePoint | null => {
                    const p = viewer.camera.pickEllipsoid(pos, scene.globe.ellipsoid);
                    if (!p) return null;
                    const c = Cesium.Cartographic.fromCartesian(p);
                    return [
                        Number(Cesium.Math.toDegrees(c.longitude).toFixed(7)),
                        Number(Cesium.Math.toDegrees(c.latitude).toFixed(7)),
                    ];
                };
                // Entity id di bawah kursor (handle didahulukan), toleransi beberapa piksel.
                const idsAt = (pos: any): string[] => {
                    const out: string[] = [];
                    for (const o of scene.drillPick(pos, 10, 10, 10)) {
                        const id = o?.id?.id;
                        if (typeof id === 'string') out.push(id);
                    }
                    return out;
                };
                const handleAt = (pos: any) => {
                    const h = idsAt(pos).find((id) => id.startsWith('h:'));
                    if (!h) return null;
                    const [, kind, idx] = h.split(':');
                    return { kind, idx: Number(idx), ent: viewer.entities.getById(h) };
                };
                const applyRoute = (cableId: string, route: RoutePoint[]) => {
                    const c = cablesRef.current.get(cableId);
                    if (c) paths.set(cableId, buildPath(Cesium, cableLngLats({ ...c, route })));
                };
                let justDragged = false;
                editHandler = new Cesium.ScreenSpaceEventHandler(viewer.canvas);
                editHandler.setInputAction((e: any) => {
                    const cableId = selCableRef.current;
                    if (!adminRef.current || !cableId || placingRef.current) return;
                    const h = handleAt(e.position);
                    const c = cablesRef.current.get(cableId);
                    if (!h || !c) return;
                    const route = c.route.map((p) => [p[0], p[1]] as RoutePoint);
                    if (h.kind === 'g') {
                        const ll = groundAt(e.position);
                        if (!ll) return;
                        route.splice(h.idx, 0, ll);
                    }
                    dragRef.current = { cableId, route, idx: h.idx, ent: h.ent };
                    scene.screenSpaceCameraController.enableInputs = false;
                }, Cesium.ScreenSpaceEventType.LEFT_DOWN);
                let lastHover = 0;
                editHandler.setInputAction((e: any) => {
                    const drag = dragRef.current;
                    if (drag) {
                        const ll = groundAt(e.endPosition);
                        if (!ll) return;
                        drag.route[drag.idx] = ll;
                        if (drag.ent) drag.ent.position = Cesium.Cartesian3.fromDegrees(ll[0], ll[1], HANDLE_HEIGHT);
                        applyRoute(drag.cableId, drag.route);
                        return;
                    }
                    if (!adminRef.current || !selCableRef.current) return;
                    const now = performance.now();
                    if (now - lastHover < 70) return;
                    lastHover = now;
                    viewer.canvas.style.cursor = handleAt(e.endPosition) ? 'grab' : '';
                }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);
                editHandler.setInputAction(() => {
                    const drag = dragRef.current;
                    if (!drag) return;
                    scene.screenSpaceCameraController.enableInputs = true;
                    dragRef.current = null;
                    justDragged = true;
                    window.setTimeout(() => { justDragged = false; }, 80);
                    commitRouteRef.current(drag.cableId, drag.route);
                }, Cesium.ScreenSpaceEventType.LEFT_UP);
                const deleteVertex = (e: any) => {
                    const cableId = selCableRef.current;
                    if (!adminRef.current || !cableId) return;
                    const h = handleAt(e.position);
                    const c = cablesRef.current.get(cableId);
                    if (!h || h.kind !== 'v' || !c) return;
                    const route = c.route.filter((_, i) => i !== h.idx);
                    applyRoute(cableId, route);
                    commitRouteRef.current(cableId, route);
                };
                editHandler.setInputAction(deleteVertex, Cesium.ScreenSpaceEventType.RIGHT_CLICK);
                editHandler.setInputAction(deleteVertex, Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
                // Klik dua kali bawaan Cesium = "ikuti entity"; matikan supaya tidak mengganggu edit.
                viewer.screenSpaceEventHandler.removeInputAction(Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);

                viewer.screenSpaceEventHandler.setInputAction((click: any) => {
                    if (justDragged) return;
                    // Mode tambah (admin): klik peta = posisi item baru.
                    const kind = placingRef.current;
                    if (kind) {
                        const p = viewer.camera.pickEllipsoid(click.position, viewer.scene.globe.ellipsoid);
                        if (!p) return;
                        const c = Cesium.Cartographic.fromCartesian(p);
                        setNewItem({
                            kind,
                            lat: Number(Cesium.Math.toDegrees(c.latitude).toFixed(7)),
                            lng: Number(Cesium.Math.toDegrees(c.longitude).toFixed(7)),
                        });
                        setPlacing(null);
                        setSelected(null);
                        setSelectedAssetId(null);
                        setSelectedCableId(null);
                        return;
                    }
                    // Handle edit dan sorotan kabel bukan objek yang bisa dipilih.
                    const all = idsAt(click.position);
                    if (all.some((x) => x.startsWith('h:'))) return;
                    const ids = all.filter((x) => x !== 'selcable');
                    // Titik aset/gedung didahulukan dari kabel yang lewat di dekatnya.
                    const id = ids.find((x) => x.startsWith('a:')) ?? ids.find((x) => x.startsWith('b:')) ?? ids.find((x) => x.startsWith('l:'));
                    if (!id) return;
                    if (id.startsWith('b:')) {
                        setSelected(id.slice(2));
                        setSelectedAssetId(null);
                        setSelectedCableId(null);
                    } else if (id.startsWith('a:')) {
                        setSelectedAssetId(id.slice(2));
                        setSelected(null);
                        setSelectedCableId(null);
                    } else if (id.startsWith('l:')) {
                        setSelectedCableId(id.slice(2));
                        setSelected(null);
                        setSelectedAssetId(null);
                    }
                }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

                // Sorotan kabel terpilih (garis putih lebar di bawah kabelnya).
                viewer.entities.add({
                    id: 'selcable',
                    polyline: {
                        positions: new Cesium.CallbackProperty(() => {
                            const id = selCableRef.current;
                            return (id && paths.get(id)?.pts) || [];
                        }, false),
                        width: 11,
                        material: Cesium.Color.WHITE.withAlpha(0.35),
                        arcType: Cesium.ArcType.NONE,
                    },
                });
                viewerRef.current = viewer;
                setViewerReady(true);
            })
            .catch((err) => setMapError(err instanceof Error ? err.message : String(err)));

        return () => {
            destroyed = true;
            setViewerReady(false);
            editHandler?.destroy();
            viewer?.destroy();
            viewerRef.current = null;
            buildingEntities.clear();
            assetEntities.clear();
            linkEntities.clear();
            flowLinks.clear();
            paths.clear();
            sigs.clear();
            handlesRef.current = [];
            dragRef.current = null;
            flowDotsRef.current = null;
        };
    }, [demo]);

    // 4. Sinkronkan kotak gedung dengan koordinat + status live.
    // PENTING: jangan pernah mengganti polygon.material setelah entity dibuat.
    // Geometri polygon Cesium dibangun asinkron; mengganti material memicu
    // pembangunan ulang, dan kalau dilakukan tiap frame/tiap data MQTT, kotaknya
    // tidak pernah sempat tampil. Warna + denyut dihitung lewat CallbackProperty
    // yang membaca statusRef.
    useEffect(() => {
        const viewer = viewerRef.current;
        const Cesium = (window as any).Cesium;
        if (!viewerReady || !viewer || !Cesium) return;

        const seen = new Set<string>();
        for (const b of buildings) {
            const pos = coordsOf(b);
            if (!pos) continue;
            const id = `b:${b.code}`;
            seen.add(id);
            const snap = live.get(keyOf(b.code));
            statusRef.current.set(id, !snap ? 'none' : snap.online ? 'online' : 'stale');
            // Two short lines instead of one long one, so neighbouring labels overlap less.
            // The "(Demo)" suffix is dropped on the map only: the banner and side list already say the data is simulated.
            const label = `${b.name.replace(/ \(Demo\)$/, '')}\n${fmtKw(snap?.powerKw ?? null)}`;

            // Geometri berubah (ukuran/posisi diedit admin): buat ulang entity-nya.
            const sig = JSON.stringify(pos);
            let ent = entitiesRef.current.get(id);
            if (ent && sigRef.current.get(id) !== sig) {
                viewer.entities.remove(ent);
                entitiesRef.current.delete(id);
                ent = undefined;
            }
            sigRef.current.set(id, sig);
            if (!ent) {
                const entityId = id;
                const material = new Cesium.ColorMaterialProperty(
                    new Cesium.CallbackProperty(() => {
                        const st = statusRef.current.get(entityId);
                        if (st === 'online') {
                            // Denyut halus untuk gedung yang sedang mengirim data.
                            return Cesium.Color.LIME.withAlpha(0.5 + 0.3 * Math.sin((performance.now() / 1000) * 2.5));
                        }
                        if (st === 'stale') return Cesium.Color.ORANGE.withAlpha(0.7);
                        return Cesium.Color.GRAY.withAlpha(0.7);
                    }, false)
                );
                ent = viewer.entities.add({
                    id,
                    position: Cesium.Cartesian3.fromDegrees(pos.lng, pos.lat, pos.height + 4),
                    polygon: {
                        hierarchy: new Cesium.PolygonHierarchy(Cesium.Cartesian3.fromDegreesArray(footprintDegrees(pos))),
                        height: 0,
                        extrudedHeight: pos.height,
                        material,
                        outline: true,
                        outlineColor: Cesium.Color.BLACK,
                    },
                    label: {
                        text: label,
                        font: '13px sans-serif',
                        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                        horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
                        pixelOffset: new Cesium.Cartesian2(0, -4),
                        fillColor: Cesium.Color.WHITE,
                        outlineColor: Cesium.Color.BLACK,
                        outlineWidth: 3,
                        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                        // Shrink labels as the camera moves away so close buildings do not cover each other.
                        scaleByDistance: new Cesium.NearFarScalar(300, 1.0, 2500, 0.7),
                        disableDepthTestDistance: Number.POSITIVE_INFINITY,
                    },
                });
                entitiesRef.current.set(id, ent);
            }
            ent.label.text = label;
        }

        // Hapus marker yang koordinatnya sudah tidak ada.
        for (const [id, ent] of entitiesRef.current) {
            if (!seen.has(id)) {
                viewer.entities.remove(ent);
                entitiesRef.current.delete(id);
                sigRef.current.delete(id);
                statusRef.current.delete(id);
            }
        }
    }, [buildings, live, viewerReady]);

    // 5. Titik trafo / sumber PLN (+ penanda sementara untuk item yang sedang ditambah).
    // Titik (point) digambar sinkron, jadi aman mengubah posisi/warna langsung.
    useEffect(() => {
        const viewer = viewerRef.current;
        const Cesium = (window as any).Cesium;
        if (!viewerReady || !viewer || !Cesium) return;

        const items: { id: string; lat: number; lng: number; color: string; text: string; size: number }[] =
            assets.map((a) => ({
                id: `a:${a.id}`,
                lat: a.lat,
                lng: a.lng,
                color: ASSET_COLOR[a.kind],
                text: assetLabel(a),
                size: a.kind === 'pln' ? 16 : 13,
            }));
        if (newItem) {
            items.push({ id: 'tmp:new', lat: newItem.lat, lng: newItem.lng, color: '#ffffff', text: `New ${PLACE_LABEL[newItem.kind]}`, size: 14 });
        }

        const seen = new Set<string>();
        for (const it of items) {
            seen.add(it.id);
            const position = Cesium.Cartesian3.fromDegrees(it.lng, it.lat, 2);
            const color = Cesium.Color.fromCssColorString(it.color);
            let ent = assetEntitiesRef.current.get(it.id);
            if (!ent) {
                ent = viewer.entities.add({
                    id: it.id,
                    position,
                    point: {
                        pixelSize: it.size,
                        color,
                        outlineColor: Cesium.Color.BLACK,
                        outlineWidth: 2,
                        disableDepthTestDistance: Number.POSITIVE_INFINITY,
                    },
                    label: {
                        text: it.text,
                        font: '12px sans-serif',
                        // Below the point, so transformer and supply labels do not collide with building labels above.
                        verticalOrigin: Cesium.VerticalOrigin.TOP,
                        pixelOffset: new Cesium.Cartesian2(0, 12),
                        scaleByDistance: new Cesium.NearFarScalar(300, 1.0, 2500, 0.7),
                        fillColor: Cesium.Color.WHITE,
                        outlineColor: Cesium.Color.BLACK,
                        outlineWidth: 3,
                        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                        disableDepthTestDistance: Number.POSITIVE_INFINITY,
                        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, 4000),
                    },
                });
                assetEntitiesRef.current.set(it.id, ent);
            } else {
                ent.position = position;
                ent.point.color = color;
                ent.point.pixelSize = it.size;
                ent.label.text = it.text;
            }
        }
        for (const [id, ent] of assetEntitiesRef.current) {
            if (!seen.has(id)) {
                viewer.entities.remove(ent);
                assetEntitiesRef.current.delete(id);
            }
        }
    }, [assets, newItem, viewerReady, assetLabel]);

    // 6. Kabel PLN/trafo -> trafo -> gedung + data untuk animasi aliran.
    // Posisi polyline dibaca lewat CallbackProperty dari pathsRef, jadi menggeser
    // belokan tidak perlu membuat ulang entity (cukup ganti isi pathsRef).
    useEffect(() => {
        const viewer = viewerRef.current;
        const Cesium = (window as any).Cesium;
        if (!viewerReady || !viewer || !Cesium) return;

        const seen = new Set<string>();
        cablesRef.current = new Map(cables.map((c) => [c.id, c]));
        for (const c of cables) {
            seen.add(c.id);
            // Kabel yang sedang diseret dibiarkan memakai rute seretan.
            if (dragRef.current?.cableId !== c.id) {
                pathsRef.current.set(c.id, buildPath(Cesium, cableLngLats(c)));
            }
            if (!linkEntitiesRef.current.has(c.id)) {
                const cableId = c.id;
                const ent = viewer.entities.add({
                    id: `l:${cableId}`,
                    polyline: {
                        positions: new Cesium.CallbackProperty(() => pathsRef.current.get(cableId)?.pts ?? [], false),
                        width: c.kind === 'mv' ? 4 : 3,
                        material: Cesium.Color.fromCssColorString(LINK_COLOR[c.kind]).withAlpha(0.9),
                        arcType: Cesium.ArcType.NONE,
                    },
                });
                linkEntitiesRef.current.set(c.id, ent);
            }
            const fl = flowLinksRef.current.get(c.id);
            if (fl) fl.energized = c.energized;
            else flowLinksRef.current.set(c.id, { energized: c.energized, dots: [] });
        }

        for (const [id, ent] of linkEntitiesRef.current) {
            if (!seen.has(id)) {
                viewer.entities.remove(ent);
                linkEntitiesRef.current.delete(id);
                pathsRef.current.delete(id);
            }
        }
        for (const [id, fl] of flowLinksRef.current) {
            if (!seen.has(id)) {
                for (const d of fl.dots) flowDotsRef.current?.remove(d);
                flowLinksRef.current.delete(id);
            }
        }
        if (selectedCableId && !seen.has(selectedCableId)) setSelectedCableId(null);
    }, [cables, viewerReady, selectedCableId]);

    const selectedCable = cables.find((c) => c.id === selectedCableId) ?? null;
    // Geometri kabel terpilih saja, supaya handle tidak dibuat ulang tiap ada data MQTT.
    const selectedCableGeo = selectedCable ? JSON.stringify(cableLngLats(selectedCable)) : '';

    // 7. Handle edit jalur kabel terpilih (khusus admin).
    useEffect(() => {
        const viewer = viewerRef.current;
        const Cesium = (window as any).Cesium;
        if (!viewerReady || !viewer || !Cesium) return;
        for (const e of handlesRef.current) viewer.entities.remove(e);
        handlesRef.current = [];
        if (!isAdmin || !selectedCableGeo) return;

        const pts = JSON.parse(selectedCableGeo) as RoutePoint[];
        const add = (kind: 'v' | 'g', idx: number, ll: RoutePoint) => {
            handlesRef.current.push(viewer.entities.add({
                id: `h:${kind}:${idx}`,
                position: Cesium.Cartesian3.fromDegrees(ll[0], ll[1], HANDLE_HEIGHT),
                point: {
                    pixelSize: kind === 'v' ? 14 : 10,
                    color: kind === 'v' ? Cesium.Color.WHITE : Cesium.Color.WHITE.withAlpha(0.45),
                    outlineColor: Cesium.Color.fromCssColorString('#0f172a'),
                    outlineWidth: 2,
                    disableDepthTestDistance: Number.POSITIVE_INFINITY,
                },
            }));
        };
        // Belokan = semua titik kecuali dua ujung; indeks i di rute = titik ke-(i+1).
        for (let i = 1; i < pts.length - 1; i++) add('v', i - 1, pts[i]);
        // Titik tengah ruas ke-i: seret untuk menyisipkan belokan di indeks rute i.
        for (let i = 0; i < pts.length - 1; i++) {
            add('g', i, [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]);
        }
    }, [selectedCableGeo, isAdmin, viewerReady]);

    // Simpan rute kabel ke server (dipanggil saat selesai menyeret / menghapus belokan).
    const commitRoute = async (cableId: string, route: RoutePoint[]) => {
        const c = cablesRef.current.get(cableId);
        if (!c) return;
        const apply = (r: RoutePoint[] | null) => {
            if (c.owner.type === 'asset') {
                setAssets((prev) => prev.map((a) => (a.id === c.owner.id ? { ...a, parentRoute: r } : a)));
            } else {
                setBuildings((prev) => prev.map((b) => (b.id === c.owner.id ? { ...b, feederRoute: r } : b)));
            }
        };
        const before = c.route;
        apply(route); // langsung tampil; dikembalikan kalau server menolak
        setCableMsg('Saving…');
        try {
            if (c.owner.type === 'asset') await setAssetRoute(c.owner.id, route);
            else await setBuildingRoute(c.owner.id, route);
            setCableMsg('Route saved.');
        } catch (err) {
            apply(before);
            setCableMsg(`Failed to save route: ${err instanceof Error ? err.message : String(err)}`);
        }
    };
    useEffect(() => { commitRouteRef.current = commitRoute; });

    const flyToPoint = (lat: number, lng: number) => {
        const viewer = viewerRef.current;
        const Cesium = (window as any).Cesium;
        if (!viewer || !Cesium) return;
        viewer.camera.flyToBoundingSphere(new Cesium.BoundingSphere(Cesium.Cartesian3.fromDegrees(lng, lat, 0), 20), {
            offset: new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-45), 250),
            duration: 1.5,
        });
    };

    const focusAsset = (a: GridAsset) => {
        selectAsset(a.id);
        flyToPoint(a.lat, a.lng);
    };

    const startPlacing = (kind: PlaceKind) => {
        setNewItem(null);
        setPlacing((cur) => (cur === kind ? null : kind));
    };

    // Pilih gedung dan terbangkan kamera ke sana (supaya gedung kecil di tampilan kampus tetap ketemu).
    const focusBuilding = (b: BuildingInfo) => {
        selectBuilding(b.code);
        const viewer = viewerRef.current;
        const Cesium = (window as any).Cesium;
        const g = coordsOf(b);
        if (!viewer || !Cesium || !g) return;
        // Arahkan kamera KE gedung (gedung di tengah layar), bukan berdiri di atasnya
        // sambil menghadap ke utara: itu membuat gedung keluar dari layar.
        const center = Cesium.Cartesian3.fromDegrees(g.lng, g.lat, g.height / 2);
        const radius = Math.max(g.w, g.d, g.height) / 2;
        viewer.camera.flyToBoundingSphere(new Cesium.BoundingSphere(center, radius), {
            offset: new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-40), Math.max(200, radius * 6)),
            duration: 1.5,
        });
    };

    const withCoords = buildings.filter((b) => coordsOf(b));
    const withoutCoords = buildings.filter((b) => !coordsOf(b));
    const selectedBuilding = buildings.find((b) => b.code === selected) ?? null;
    const selectedLive = selectedBuilding ? live.get(keyOf(selectedBuilding.code)) : undefined;
    const selectedAsset = assets.find((a) => a.id === selectedAssetId) ?? null;
    // Sidebar punya dua mode: daftar (gedung, PLN, trafo) atau detail satu item.
    // Saat detail terbuka, daftar disembunyikan dan ada tombol "Back to list".
    const detailOpen = !!(selectedBuilding || selectedAsset || selectedCable || (isAdmin && newItem));
    const closeDetail = () => {
        setSelected(null);
        setSelectedAssetId(null);
        setSelectedCableId(null);
        setNewItem(null);
    };
    const plnAssets = assets.filter((a) => a.kind === 'pln');
    const trafoAssets = assets.filter((a) => a.kind === 'trafo');
    // Zona untuk form gedung baru, diambil dari gedung yang sudah ada.
    const zones: ZoneOption[] = Array.from(
        new Map(buildings.filter((b) => b.zone).map((b) => [b.zone!.id, b.zone!])).values()
    ).sort((a, b) => a.code.localeCompare(b.code));

    const assetList = (title: string, kind: AssetKind, list: GridAsset[]) => (
        <section>
            <h2 className="text-sm font-semibold mb-2 flex items-center gap-2">
                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: ASSET_COLOR[kind] }} />
                {title} ({list.length})
            </h2>
            {list.length === 0 ? (
                <p className="text-xs text-slate-500">None yet.{isAdmin ? ` Click "+ ${ASSET_LABEL[kind]}" above the map.` : ''}</p>
            ) : (
                <ul className="space-y-1 text-sm">
                    {list.map((a) => (
                        <li key={a.id}>
                            <button onClick={() => focusAsset(a)}
                                className={`w-full flex justify-between items-center rounded px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-left ${selectedAssetId === a.id ? 'bg-slate-200 dark:bg-slate-800' : ''}`}>
                                <span>{a.code} <span className="text-slate-500 dark:text-slate-400">— {a.name}</span></span>
                                <span className="text-xs text-slate-500 dark:text-slate-400">{a.capacityKva ? `${a.capacityKva} kVA` : a.voltage ?? ''}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );

    // Isi form admin saat gedung yang dipilih berganti.
    useEffect(() => {
        if (!selectedBuilding) return;
        const r = rawCoords(selectedBuilding);
        const g = coordsOf(selectedBuilding);
        setDraft({
            lat: r.lat != null ? String(r.lat) : '',
            lng: r.lng != null ? String(r.lng) : (r.lon != null ? String(r.lon) : ''),
            w: String(g?.w ?? 30),
            d: String(g?.d ?? 20),
            rot: String(g?.rot ?? 0),
            fl: String(r.fl ?? 3),
            fh: String(r.fh ?? 4),
        });
        setSaveMsg(null);
        setFeederDraft(selectedBuilding.feederAssetId ?? '');
        setFeederMsg(null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selected]);

    const saveFeeder = async () => {
        if (!selectedBuilding) return;
        const id = selectedBuilding.id;
        const trafoId = feederDraft || null;
        setFeederBusy(true);
        setFeederMsg(null);
        try {
            await setBuildingFeeder(id, trafoId);
            // Ganti trafo = server me-reset belokan kabel lama.
            setBuildings((prev) => prev.map((x) => (x.id === id
                ? { ...x, feederAssetId: trafoId, feederRoute: x.feederAssetId === trafoId ? x.feederRoute : null }
                : x)));
            setFeederMsg('Saved.');
        } catch (err) {
            setFeederMsg(`Failed: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            setFeederBusy(false);
        }
    };

    // Teks rantai suplai untuk panel: "T2 — Trafo Labtek ← T1 ← PLN-1".
    const supplyChain = (trafoId: string | null | undefined) => {
        const trafo = trafoId ? assets.find((a) => a.id === trafoId) : undefined;
        if (!trafo) return null;
        const chain: string[] = [];
        const seen = new Set([trafo.id]);
        let last: GridAsset = trafo;
        let cur = trafo.parentId ? assets.find((a) => a.id === trafo.parentId) : undefined;
        while (cur && !seen.has(cur.id)) {
            chain.push(cur.code);
            seen.add(cur.id);
            last = cur;
            const parentId = cur.parentId;
            cur = parentId ? assets.find((a) => a.id === parentId) : undefined;
        }
        const reachesPln = last.kind === 'pln';
        return `${trafo.code} — ${trafo.name}${chain.map((c) => ` ← ${c}`).join('')}${reachesPln ? '' : ' (not yet connected to a PLN supply)'}`;
    };

    const saveBuilding = async () => {
        if (!selectedBuilding) return;
        const num = (k: string) => Number(draft[k]);
        const values = FIELDS.map(([k]) => num(k));
        if (values.some((v) => !Number.isFinite(v))) {
            setSaveMsg('All fields must be numbers.');
            return;
        }
        const lat = num('lat');
        const lng = num('lng');
        if (Math.abs(lat) > 90 || Math.abs(lng) > 180) {
            setSaveMsg('Latitude must be -90..90 and longitude -180..180.');
            return;
        }
        if (num('w') <= 0 || num('d') <= 0 || num('fl') <= 0 || num('fh') <= 0) {
            setSaveMsg('Width, length, floors and height must be greater than 0.');
            return;
        }
        const mapCoordinates = {
            ...rawCoords(selectedBuilding),
            lat,
            lng,
            w: num('w'),
            d: num('d'),
            rot: num('rot'),
            fl: num('fl'),
            fh: num('fh'),
        };

        setSaving(true);
        setSaveMsg(null);
        try {
            const res = await fetch(`${API_URL}/api/buildings/${selectedBuilding.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                body: JSON.stringify({ mapCoordinates }),
            });
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error(json.error || `HTTP ${res.status}`);
            const id = selectedBuilding.id;
            setBuildings((prev) => prev.map((x) => (x.id === id ? { ...x, mapCoordinates } : x)));
            setSaveMsg('Saved.');
        } catch (err) {
            setSaveMsg(`Failed to save: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-background-light dark:bg-slate-950 font-display text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
            {demo ? (
                <DemoHeader
                    title="Live Map Demo (Simulated)"
                    subtitle="3D Grid Topology • Simulated Data"
                    icon="map"
                />
            ) : (
                <MonitoringHeader />
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 md:px-6 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111318] text-xs shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {demo ? 'Power Grid Live Map (Simulated)' : 'ITERA Power Live Map'}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500 dark:text-slate-400">
                        {demo ? 'Locally simulated data' : 'Real data from MQTT'} · {lastUpdate ? `updated ${fmtTime(lastUpdate)}` : 'waiting for data'}
                    </span>
                </div>
                <span className={socketOk ? 'text-emerald-600 dark:text-lime-400 font-medium' : 'text-orange-600 dark:text-orange-400 font-medium'}>
                    {demo ? '● Simulation running' : (socketOk ? '● Real-time connected' : '● Real-time disconnected')}
                </span>
            </div>

            <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
                <div className="relative flex-1 min-h-[420px] bg-slate-200 dark:bg-slate-950">
                    <div ref={containerRef} className={`absolute inset-0 ${placing ? 'cursor-crosshair' : ''}`} />
                    {isAdmin && !mapError && (
                        <div className="absolute top-3 left-3 z-10 flex flex-wrap gap-2">
                            {(['building', 'trafo', 'pln'] as PlaceKind[]).map((k) => (
                                <button
                                    key={k}
                                    onClick={() => startPlacing(k)}
                                    className={`rounded px-3 py-1.5 text-xs font-semibold shadow ${placing === k
                                        ? 'bg-amber-500 text-slate-900'
                                        : 'bg-white/95 dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                                >
                                    + {PLACE_LABEL[k]}
                                </button>
                            ))}
                        </div>
                    )}
                    {placing && (
                        <div className="absolute top-14 left-3 z-10 rounded bg-amber-500 text-slate-900 px-3 py-1.5 text-xs font-semibold shadow flex items-center gap-3">
                            Click on the map to place a new {PLACE_LABEL[placing]}
                            <button onClick={() => setPlacing(null)} className="underline">Cancel</button>
                        </div>
                    )}
                    {mapError && (
                        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-orange-700 dark:text-orange-300">
                            The map could not be loaded: {mapError}. Check your internet connection.
                        </div>
                    )}
                </div>

                <aside ref={asideRef} className="w-full lg:w-96 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 overflow-y-auto p-4 space-y-4">
                    {/* Sedang melihat detail: daftar disembunyikan, tombol kembali di atas. */}
                    {detailOpen && (
                        <button
                            onClick={closeDetail}
                            className="flex items-center gap-1 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                        >
                            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                            Back to list
                        </button>
                    )}
                    {/* Form item baru setelah admin klik di peta. */}
                    {isAdmin && newItem && newItem.kind === 'building' && (
                        <NewBuildingForm
                            key={`${newItem.lat},${newItem.lng}`}
                            lat={newItem.lat}
                            lng={newItem.lng}
                            zones={zones}
                            trafoOptions={trafoAssets}
                            onCancel={() => setNewItem(null)}
                            onCreated={async (code) => {
                                setNewItem(null);
                                await loadBuildings().catch(() => {});
                                selectBuilding(code);
                            }}
                        />
                    )}
                    {isAdmin && newItem && newItem.kind !== 'building' && (
                        <AssetForm
                            key={`${newItem.kind}:${newItem.lat},${newItem.lng}`}
                            kind={newItem.kind}
                            allAssets={assets}
                            initialLat={newItem.lat}
                            initialLng={newItem.lng}
                            onCancel={() => setNewItem(null)}
                            onSaved={(a) => {
                                setNewItem(null);
                                setAssets((prev) => [...prev, a]);
                                selectAsset(a.id);
                            }}
                        />
                    )}

                    {/* Gedung terpilih (foto, status, sumber listrik) tampil paling atas seperti aset. */}
                    {selectedBuilding && (
                        <section className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-transparent p-3 text-sm space-y-2">
                            <h2 className="font-semibold">{selectedBuilding.name} ({selectedBuilding.code})</h2>
                            {/* Mode demo tidak memakai API, jadi tidak ada foto. */}
                            {!demo && (
                                <BuildingPhoto
                                    key={selectedBuilding.id}
                                    buildingId={selectedBuilding.id}
                                    buildingName={selectedBuilding.name}
                                    canEdit={isAdmin}
                                    className="aspect-video"
                                />
                            )}
                            {!demo && (
                                <Link to={`/building/${selectedBuilding.id}`} className="inline-block text-xs underline text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white">
                                    Open building details →
                                </Link>
                            )}
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                {selectedLive
                                    ? `${selectedLive.online ? 'Online' : 'No data'} · last seen ${fmtTime(selectedLive.lastSeen)}`
                                    : 'No MQTT data since the server started'}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                                Supplied from: {supplyChain(selectedBuilding.feederAssetId)
                                    ?? <span className="text-orange-600 dark:text-orange-300">not yet connected to a transformer</span>}
                                {cables.some((c) => c.id === `lv:${selectedBuilding.id}`) && (
                                    <button onClick={() => selectCable(`lv:${selectedBuilding.id}`)} className="ml-2 underline text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white">
                                        {isAdmin ? 'edit cable route' : 'view cable'}
                                    </button>
                                )}
                            </p>
                            {selectedLive && Object.entries(selectedLive.sensors).map(([sensorId, params]) => (
                                <div key={sensorId}>
                                    <div className="text-xs font-medium text-slate-600 dark:text-slate-300">Sensor {sensorId}</div>
                                    <table className="w-full text-xs">
                                        <tbody>
                                            {Object.entries(params).map(([param, v]) => (
                                                <tr key={param} className="border-t border-slate-200 dark:border-slate-800">
                                                    <td className="py-0.5 text-slate-500 dark:text-slate-400">{param}</td>
                                                    <td className="py-0.5 text-right">
                                                        {Number.isFinite(v.value) ? v.value.toFixed(2) : '—'} {v.unit}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ))}
                        </section>
                    )}
                    {isAdmin && selectedBuilding && (
                        <section className="rounded border border-amber-400 dark:border-amber-600/50 bg-amber-50/50 dark:bg-transparent p-3 text-sm space-y-2">
                            <h2 className="font-semibold">Building power supply (admin)</h2>
                            <label className="flex flex-col gap-0.5 text-xs">
                                <span className="text-slate-500 dark:text-slate-400">Supplied from transformer</span>
                                <select
                                    value={feederDraft}
                                    onChange={(e) => setFeederDraft(e.target.value)}
                                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-slate-900 dark:text-slate-100"
                                >
                                    <option value="">— not connected —</option>
                                    {trafoAssets.map((t) => (
                                        <option key={t.id} value={t.id}>{t.code} — {t.name}</option>
                                    ))}
                                </select>
                                {trafoAssets.length === 0 && (
                                    <span className="text-slate-500">No transformers yet. Add one first with "+ Transformer".</span>
                                )}
                            </label>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={saveFeeder}
                                    disabled={feederBusy || feederDraft === (selectedBuilding.feederAssetId ?? '')}
                                    className="rounded bg-amber-500 px-3 py-1 text-slate-900 font-semibold disabled:opacity-50"
                                >
                                    {feederBusy ? 'Saving…' : 'Save supply'}
                                </button>
                                {feederMsg && <span className="text-xs text-slate-600 dark:text-slate-300">{feederMsg}</span>}
                            </div>
                        </section>
                    )}
                    {isAdmin && selectedBuilding && (
                        <section className="rounded border border-amber-400 dark:border-amber-600/50 bg-amber-50/50 dark:bg-transparent p-3 text-sm space-y-2">
                            <h2 className="font-semibold">Building footprint (admin)</h2>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                                {FIELDS.map(([k, label]) => (
                                    <label key={k} className="flex flex-col gap-0.5">
                                        <span className="text-slate-500 dark:text-slate-400">{label}</span>
                                        <input
                                            type="number"
                                            step="any"
                                            value={draft[k] ?? ''}
                                            onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
                                            className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-slate-900 dark:text-slate-100"
                                        />
                                    </label>
                                ))}
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={saveBuilding}
                                    disabled={saving}
                                    className="rounded bg-amber-500 px-3 py-1 text-slate-900 font-semibold disabled:opacity-50"
                                >
                                    {saving ? 'Saving…' : 'Save'}
                                </button>
                                {saveMsg && <span className="text-xs text-slate-600 dark:text-slate-300">{saveMsg}</span>}
                            </div>
                            <p className="text-xs text-slate-500">
                                w = width, d = length (meters); rot = rotation (degrees); fl = number of floors; fh = height per floor (meters).
                            </p>
                        </section>
                    )}

                    {/* Sambungan & beban aset terpilih (untuk semua user). */}
                    {selectedCable && (() => {
                        const lls = cableLngLats(selectedCable);
                        return (
                            <section className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-transparent p-3 text-sm space-y-1">
                                <h2 className="font-semibold flex items-center gap-2">
                                    <span className="inline-block h-1 w-5 rounded" style={{ background: LINK_COLOR[selectedCable.kind] }} />
                                    Cable {selectedCable.fromLabel} → {selectedCable.toLabel}
                                </h2>
                                <p className="text-xs text-slate-600 dark:text-slate-300">
                                    {selectedCable.kind === 'mv' ? 'Medium voltage (upstream → transformer)' : 'Low voltage (transformer → building)'}
                                    {' · '}{selectedCable.energized ? 'energized' : 'no online building downstream'}
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Length on map ≈ {routeLengthM(lls).toFixed(0)} m · {selectedCable.route.length} bends
                                </p>
                                {isAdmin ? (
                                    <>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            Drag a white point to move a bend. Drag a transparent point in the middle of a segment
                                            to add a bend. Right-click or double-click a white point to remove it.
                                            Cable ends follow the asset or building position. Changes are saved immediately.
                                        </p>
                                        <div className="flex items-center gap-2 pt-1">
                                            <button
                                                onClick={() => commitRoute(selectedCable.id, [])}
                                                disabled={selectedCable.route.length === 0}
                                                className="rounded border border-slate-300 dark:border-slate-600 px-3 py-1 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                                            >
                                                Straighten (remove all bends)
                                            </button>
                                            <button onClick={() => selectCable(null)} className="rounded border border-slate-300 dark:border-slate-600 px-3 py-1 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800">
                                                Close
                                            </button>
                                        </div>
                                        {cableMsg && <p className="text-xs text-slate-600 dark:text-slate-300">{cableMsg}</p>}
                                    </>
                                ) : (
                                    <p className="text-xs text-slate-500">Cable routes are drawn by an admin and may differ from the actual routes.</p>
                                )}
                            </section>
                        );
                    })()}

                    {selectedAsset && (() => {
                        const load = loads.get(selectedAsset.id);
                        const src = selectedAsset.parentId ? assets.find((a) => a.id === selectedAsset.parentId) : undefined;
                        const fedBuildings = selectedAsset.kind === 'trafo'
                            ? buildings.filter((b) => b.feederAssetId === selectedAsset.id)
                            : [];
                        const fedTrafos = assets.filter((a) => a.parentId === selectedAsset.id);
                        const pct = selectedAsset.capacityKva && load ? (load.kw / selectedAsset.capacityKva) * 100 : null;
                        const upCable = cables.find((c) => c.id === `mv:${selectedAsset.id}`);
                        return (
                            <section className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-transparent p-3 text-sm space-y-1">
                                <h2 className="font-semibold">Connections of {ASSET_LABEL[selectedAsset.kind]} {selectedAsset.code}</h2>
                                {selectedAsset.kind === 'trafo' && (
                                    <p className="text-xs text-slate-600 dark:text-slate-300">
                                        Source: {src
                                            ? `${ASSET_LABEL[src.kind]} ${src.code} — ${src.name}`
                                            : <span className="text-orange-600 dark:text-orange-300">not connected</span>}
                                        {upCable && (
                                            <button onClick={() => selectCable(upCable.id)} className="ml-2 underline text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white">
                                                {isAdmin ? 'edit cable route' : 'view cable'}
                                            </button>
                                        )}
                                    </p>
                                )}
                                <p className="text-xs text-slate-600 dark:text-slate-300">
                                    Current load: {load ? `${load.kw.toFixed(1)} kW` : '—'}
                                    {pct !== null && <> (≈{pct.toFixed(0)}% of {selectedAsset.capacityKva} kVA)</>}
                                    {load && <> · {load.onlineBuildings}/{load.totalBuildings} buildings online</>}
                                </p>
                                {selectedAsset.kind === 'trafo' && (
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Buildings: {fedBuildings.length ? fedBuildings.map((b) => b.name).join(', ') : 'none yet'}
                                    </p>
                                )}
                                {(selectedAsset.kind === 'pln' || fedTrafos.length > 0) && (
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Downstream transformers: {fedTrafos.length ? fedTrafos.map((a) => a.code).join(', ') : 'none yet'}
                                    </p>
                                )}
                            </section>
                        );
                    })()}

                    {/* Detail aset terpilih; admin bisa langsung mengubah/menghapus. */}
                    {selectedAsset && (
                        isAdmin ? (
                            <AssetForm
                                key={selectedAsset.id}
                                kind={selectedAsset.kind}
                                allAssets={assets}
                                asset={selectedAsset}
                                onCancel={() => selectAsset(null)}
                                onSaved={(a) => setAssets((prev) => prev.map((x) => (x.id === a.id ? a : x)))}
                                onDeleted={(id) => {
                                    setAssets((prev) => prev.filter((x) => x.id !== id));
                                    selectAsset(null);
                                }}
                            />
                        ) : (
                            <section className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-transparent p-3 text-sm space-y-1">
                                <h2 className="font-semibold">{ASSET_LABEL[selectedAsset.kind]} {selectedAsset.code}</h2>
                                <p>{selectedAsset.name}</p>
                                {selectedAsset.voltage && <p className="text-xs text-slate-500 dark:text-slate-400">Voltage: {selectedAsset.voltage}</p>}
                                {selectedAsset.capacityKva && <p className="text-xs text-slate-500 dark:text-slate-400">Capacity: {selectedAsset.capacityKva} kVA</p>}
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Coordinates: {selectedAsset.lat.toFixed(6)}, {selectedAsset.lng.toFixed(6)}
                                </p>
                                {selectedAsset.notes && <p className="text-xs text-slate-500 dark:text-slate-400">{selectedAsset.notes}</p>}
                            </section>
                        )
                    )}

                    {/* Daftar gedung/aset hanya tampil kalau tidak sedang melihat detail. */}
                    {!detailOpen && (<>
                    <section>
                        <h2 className="text-sm font-semibold mb-2">Buildings ({withCoords.length} on map)</h2>
                        <ul className="space-y-1 text-sm">
                            {withCoords.map((b) => {
                                const s = live.get(keyOf(b.code));
                                return (
                                    <li key={b.id}>
                                        <button
                                            onClick={() => focusBuilding(b)}
                                            className={`w-full flex justify-between items-center rounded px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-left gap-2 ${selected === b.code ? 'bg-slate-200 dark:bg-slate-800' : ''}`}
                                        >
                                            <span className="flex items-center gap-2 min-w-0">
                                                <span className={`inline-block shrink-0 h-2 w-2 rounded-full ${!s ? 'bg-slate-400 dark:bg-slate-500' : s.online ? 'bg-emerald-500 dark:bg-lime-400' : 'bg-orange-500 dark:bg-orange-400'}`} />
                                                <span className="truncate">{b.name}</span>
                                            </span>
                                            <span className="text-slate-600 dark:text-slate-300 shrink-0">{fmtKw(s?.powerKw ?? null)}</span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>

                    {assetList('PLN Supply', 'pln', plnAssets)}
                    {assetList('Transformers', 'trafo', trafoAssets)}

                    {withoutCoords.length > 0 && (
                        <section>
                            <h2 className="text-sm font-semibold mb-1">No coordinates yet ({withoutCoords.length})</h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
                                These buildings are not shown on the map until lat/lng coordinates are set.
                            </p>
                            <ul className="text-xs text-slate-500 dark:text-slate-400 space-y-0.5">
                                {withoutCoords.map((b) => (
                                    <li key={b.id}>
                                        <button onClick={() => selectBuilding(b.code)} className="hover:text-slate-900 dark:hover:text-white text-left">
                                            {b.name}
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    )}
                    </>)}

                </aside>
            </div>
        </div>
    );
}

export default LiveMap;
