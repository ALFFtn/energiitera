import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ThemeToggle } from './ThemeToggle';

interface DemoHeaderProps {
    title: string;
    subtitle: string;
    icon: string;
    statusLabel?: string;
}

export function DemoHeader({ title, subtitle, icon, statusLabel = 'Live (Simulasi)' }: DemoHeaderProps) {
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const location = useLocation();
    const isActive = (path: string) => location.pathname === path;

    const navLinks = [
        { path: '/demo', label: 'Monitoring', icon: 'apartment' },
        { path: '/demo/live-map', label: 'Live Map', icon: 'map' },
        { path: '/about', label: 'About', icon: 'info' },
    ];

    return (
        <>
            {/* Banner mode tamu */}
            <div className="bg-primary text-white px-4 py-2 flex flex-wrap items-center justify-center gap-2 text-sm text-center shrink-0">
                <span className="material-symbols-outlined text-[18px]">visibility</span>
                <span className="font-medium">Mode Tamu — Data di halaman ini simulasi untuk keperluan demo/promosi, bukan data gedung sungguhan.</span>
                <Link to="/login" className="underline font-semibold whitespace-nowrap hover:text-blue-100 transition-colors">
                    Login untuk Akses Penuh →
                </Link>
            </div>

            {/* Header */}
            <header className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#111318] px-4 md:px-6 py-3 sticky top-0 z-40 shrink-0 transition-colors">
                <div className="flex items-center gap-3 md:gap-8">
                    <button
                        className="md:hidden p-2 -ml-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                        aria-label="Toggle demo navigation"
                    >
                        <span className="material-symbols-outlined text-2xl">
                            {mobileMenuOpen ? 'close' : 'menu'}
                        </span>
                    </button>

                    <div className="flex items-center gap-3">
                        <div className="size-9 md:size-10 flex items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
                            <span className="material-symbols-outlined text-[22px] md:text-[24px]">{icon}</span>
                        </div>
                        <div>
                            <h2 className="text-base md:text-lg font-bold leading-tight tracking-tight">{title}</h2>
                            <p className="text-xs text-slate-500 dark:text-slate-400 hidden sm:block">{subtitle}</p>
                        </div>
                    </div>

                    <nav className="hidden md:flex items-center gap-6">
                        {navLinks.map((link) => (
                            <Link
                                key={link.path}
                                to={link.path}
                                className={`text-sm font-medium leading-normal transition-colors ${isActive(link.path)
                                    ? 'text-primary dark:text-white'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-primary dark:hover:text-white'
                                }`}
                            >
                                {link.label}
                            </Link>
                        ))}
                    </nav>
                </div>

                <div className="flex items-center gap-2 md:gap-4">
                    <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-full border bg-emerald-500/10 border-emerald-500/20">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{statusLabel}</span>
                    </div>
                    <ThemeToggle />
                    <Link
                        to="/login"
                        className="flex items-center gap-2 px-3 md:px-4 py-2 bg-primary text-white rounded-lg hover:bg-blue-600 transition-colors text-sm font-medium"
                    >
                        <span className="material-symbols-outlined text-[18px]">login</span>
                        <span>Login</span>
                    </Link>
                </div>
            </header>

            {mobileMenuOpen && (
                <div className="md:hidden fixed inset-0 z-50" onClick={() => setMobileMenuOpen(false)}>
                    <div className="absolute inset-0 bg-black/50" />
                    <nav
                        className="absolute top-0 left-0 bottom-0 w-64 bg-white dark:bg-[#111318] shadow-xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
                            <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                                <span className="material-symbols-outlined text-2xl text-primary">bolt</span>
                                <span className="font-bold">GridMonitor Demo</span>
                            </div>
                            <button
                                onClick={() => setMobileMenuOpen(false)}
                                className="p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                            >
                                <span className="material-symbols-outlined">close</span>
                            </button>
                        </div>
                        <div className="py-4">
                            {navLinks.map((link) => (
                                <Link
                                    key={link.path}
                                    to={link.path}
                                    onClick={() => setMobileMenuOpen(false)}
                                    className={`flex items-center gap-3 px-4 py-3 text-sm font-medium transition-colors ${isActive(link.path)
                                        ? 'bg-primary/10 text-primary border-r-2 border-primary'
                                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                                    }`}
                                >
                                    <span className="material-symbols-outlined text-xl">{link.icon}</span>
                                    {link.label}
                                </Link>
                            ))}
                        </div>
                    </nav>
                </div>
            )}
        </>
    );
}
