import { Link } from 'react-router-dom';
import { ThemeToggle } from '../components/common/ThemeToggle';
import { ABOUT } from '../config/about';

// Public About page (/about): who built GridMonitor, what it does, how it
// works, and what it has achieved. All personal content lives in
// config/about.ts. A field left as `null` there is shown as a yellow
// "To be filled" marker, so missing facts are never replaced by invented text.

function ToFill({ what }: { what: string }) {
    return (
        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400">
            <span className="material-symbols-outlined text-[14px]">edit_note</span>
            To be filled: {what}
        </span>
    );
}

function Section({ icon, title, children }: { icon: string; title: string; children: React.ReactNode }) {
    return (
        <section className="rounded-2xl p-6 md:p-8 bg-white dark:bg-card-dark/75 border border-slate-200 dark:border-white/10 shadow-sm dark:shadow-xl transition-colors">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white mb-4">
                <span className="material-symbols-outlined text-primary">{icon}</span>
                {title}
            </h2>
            {children}
        </section>
    );
}

const FEATURES = [
    { icon: 'speed', title: 'Real-time LVMDP monitoring', text: 'Per-phase voltage (L-N and L-L), current, active and reactive power, power factor, frequency, energy and panel temperature for each building.' },
    { icon: 'map', title: '3D campus live map', text: 'Buildings drawn on a CesiumJS map, linked to the grid topology from the PLN 20 kV supply through the transformers to each building.' },
    { icon: 'notifications_active', title: 'Connectivity alerts', text: 'Telegram notifications when a building or the MQTT worker goes offline and when it comes back.' },
    { icon: 'download', title: 'History and export', text: 'Parameter history charts and CSV snapshots of building data for reporting.' },
];

const PIPELINE = [
    { icon: 'electric_meter', title: 'Energy meter', text: 'Schneider iEM3255 at each building LVMDP' },
    { icon: 'memory', title: 'Gateway', text: 'Raspberry Pi reads the meter over Modbus RS485 and publishes over MQTT' },
    { icon: 'hub', title: 'MQTT broker', text: 'Topic energy/buildings/{zone}/{building}/{sensor}/{parameter}' },
    { icon: 'dns', title: 'API and worker', text: 'Node.js, Express, MQTT worker with batch writes to MySQL 8' },
    { icon: 'monitoring', title: 'Web dashboard', text: 'React and Vite client, live updates through Socket.IO' },
];

export function AboutPage() {
    const { author, contributions, highlights, impact, links } = ABOUT;

    return (
        <div className="bg-background-light dark:bg-background-dark text-slate-900 dark:text-white font-display min-h-screen flex flex-col overflow-x-hidden">
            {/* Header */}
            <header className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#111318] px-4 md:px-6 py-3 sticky top-0 z-40 transition-colors">
                <div className="flex items-center gap-3">
                    <div className="size-9 md:size-10 flex items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
                        <span className="material-symbols-outlined text-[22px] md:text-[24px]">bolt</span>
                    </div>
                    <div>
                        <h1 className="text-base md:text-lg font-bold leading-tight tracking-tight">GridMonitor</h1>
                        <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">About the project</p>
                    </div>
                </div>
                <div className="flex items-center gap-2 md:gap-4">
                    <Link to="/demo" className="hidden sm:inline text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-primary dark:hover:text-white transition-colors">Live demo</Link>
                    <Link to="/demo/live-map" className="hidden sm:inline text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-primary dark:hover:text-white transition-colors">Live map</Link>
                    <ThemeToggle />
                    <Link to="/login" className="flex items-center gap-2 px-3 md:px-4 py-2 bg-primary text-white rounded-lg hover:bg-blue-600 transition-colors text-sm font-medium">
                        <span className="material-symbols-outlined text-[18px]">login</span>
                        <span>Login</span>
                    </Link>
                </div>
            </header>

            <main className="flex-1 w-full max-w-5xl mx-auto p-4 md:p-8 flex flex-col gap-6">
                {/* Intro */}
                <div className="py-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-primary mb-2">Electrical Building Monitoring System</p>
                    <h2 className="text-3xl md:text-4xl font-bold tracking-tight mb-4">Real-time energy monitoring for a university campus</h2>
                    <p className="text-slate-600 dark:text-slate-300 text-base leading-relaxed max-w-3xl">
                        GridMonitor collects electrical measurements from the low voltage main distribution panels (LVMDP)
                        of buildings at Institut Teknologi Sumatera (ITERA) and shows them live on the web, together with
                        a map of how each building is fed from the grid.
                    </p>
                    <div className="mt-6 flex flex-wrap gap-3">
                        <Link to="/demo" className="flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-lg hover:bg-blue-600 transition-colors text-sm font-bold">
                            <span className="material-symbols-outlined text-[18px]">visibility</span>
                            Open the live demo
                        </Link>
                        <Link to="/demo/live-map" className="flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-[#3b4354] bg-white dark:bg-[#1b1f27] text-sm font-bold hover:border-primary hover:text-primary transition-colors">
                            <span className="material-symbols-outlined text-[18px]">map</span>
                            Open the live map
                        </Link>
                    </div>
                </div>

                {/* Author */}
                <Section icon="person" title="About the author">
                    <div className="flex flex-col gap-3">
                        <p className="text-xl font-bold">{author.name}</p>
                        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                            <span className="font-medium">Role:</span>
                            {author.role ?? <ToFill what="role in this project" />}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                            <span className="font-medium">Education:</span>
                            {author.education ?? <ToFill what="degree, university and years" />}
                        </div>
                        <div className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                            {author.bio ?? <ToFill what="short bio in the first person" />}
                        </div>
                        {(author.email || author.linkedin || author.portfolio) && (
                            <div className="flex flex-wrap gap-4 text-sm">
                                {author.email && (
                                    <a href={`mailto:${author.email}`} className="flex items-center gap-1 text-primary hover:underline">
                                        <span className="material-symbols-outlined text-[16px]">mail</span>{author.email}
                                    </a>
                                )}
                                {author.portfolio && (
                                    <a href={author.portfolio} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-primary hover:underline">
                                        <span className="material-symbols-outlined text-[16px]">public</span>Portfolio
                                    </a>
                                )}
                                {author.linkedin && (
                                    <a href={author.linkedin} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-primary hover:underline">
                                        <span className="material-symbols-outlined text-[16px]">link</span>LinkedIn
                                    </a>
                                )}
                            </div>
                        )}
                    </div>
                </Section>

                {/* Contributions */}
                <Section icon="construction" title="What I built">
                    {contributions && contributions.length > 0 ? (
                        <ul className="list-disc pl-5 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                            {contributions.map((item) => <li key={item}>{item}</li>)}
                        </ul>
                    ) : (
                        <ToFill what="the parts you designed or built yourself (hardware, firmware, backend, frontend)" />
                    )}
                </Section>

                {/* Results */}
                <Section icon="insights" title="Results so far">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
                        {highlights.map((h) => (
                            <div key={h.label} className="rounded-xl p-4 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                                <p className="text-2xl font-bold text-primary">{h.value}</p>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{h.label}</p>
                            </div>
                        ))}
                    </div>
                    <div className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {impact ?? <ToFill what="one real finding or impact, e.g. a load imbalance or outage the system revealed" />}
                    </div>
                </Section>

                {/* Features */}
                <Section icon="dashboard" title="What the system does">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {FEATURES.map((f) => (
                            <div key={f.title} className="flex gap-3">
                                <span className="material-symbols-outlined text-primary mt-0.5">{f.icon}</span>
                                <div>
                                    <p className="text-sm font-bold">{f.title}</p>
                                    <p className="text-sm text-slate-500 dark:text-slate-400">{f.text}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </Section>

                {/* Architecture */}
                <Section icon="account_tree" title="How it works">
                    <div className="flex flex-col md:flex-row md:items-stretch gap-2">
                        {PIPELINE.map((step, i) => (
                            <div key={step.title} className="flex md:flex-col items-center gap-2 md:flex-1">
                                <div className="flex-1 w-full rounded-xl p-4 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                                    <span className="material-symbols-outlined text-primary">{step.icon}</span>
                                    <p className="text-sm font-bold mt-1">{step.title}</p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{step.text}</p>
                                </div>
                                {i < PIPELINE.length - 1 && (
                                    <span className="material-symbols-outlined text-slate-400 rotate-90 md:rotate-0 md:hidden">arrow_forward</span>
                                )}
                            </div>
                        ))}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-4">
                        The system runs on a campus server with Docker Compose (MySQL, API with MQTT worker, nginx).
                        The public demo uses simulated values and never shows real building data.
                    </p>
                </Section>

                {/* Links */}
                <Section icon="link" title="Documentation">
                    <div className="flex flex-col gap-3 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">Source code:</span>
                            {links.repository
                                ? <a href={links.repository} target="_blank" rel="noreferrer" className="text-primary hover:underline break-all">{links.repository}</a>
                                : <ToFill what="repository link, or remove this line" />}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">Report:</span>
                            {links.report
                                ? <a href={links.report} target="_blank" rel="noreferrer" className="text-primary hover:underline break-all">{links.report}</a>
                                : <ToFill what="link to a report or paper, or remove this line" />}
                        </div>
                    </div>
                </Section>
            </main>

            <footer className="border-t border-slate-200 dark:border-white/10 py-6 text-center text-xs text-slate-400 dark:text-slate-500">
                GridMonitor, Electrical Building Monitoring System, built by {author.name}
            </footer>
        </div>
    );
}
