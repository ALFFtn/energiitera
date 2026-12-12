export function AnalyticsDescription() {
    return (
        <main className="flex-1 flex flex-col items-center justify-center p-6 md:p-12">
            <div className="max-w-3xl w-full">
                {/* Main Content */}
                <div className="text-center mb-12">
                    <div className="flex items-center justify-center gap-3 mb-6">
                        <span className="material-symbols-outlined text-6xl text-blue-500">analytics</span>
                    </div>
                    <h1 className="text-4xl md:text-5xl font-black text-slate-900 dark:text-white mb-4 tracking-tight">
                        Analytics & Reporting
                    </h1>
                    <p className="text-xl text-slate-600 dark:text-[#9ca6ba] font-medium">
                        Data Analysis and Reporting
                    </p>
                </div>

                {/* Description */}
                <div className="bg-white dark:bg-[#1e232e] border border-slate-200 dark:border-[#282e39] rounded-2xl p-8 md:p-10 mb-10">
                    <p className="text-lg text-slate-700 dark:text-[#c5d0f0] leading-relaxed mb-6">
                        The Analytics and Reporting module gives in-depth analysis and reports on energy consumption across the campus. Historical data shows trends, usage patterns and chances to save energy.
                    </p>
                    <p className="text-lg text-slate-700 dark:text-[#c5d0f0] leading-relaxed">
                        Clear charts support decisions on energy management, budget planning and campus sustainability.
                    </p>
                </div>

                {/* Key Metrics */}
                <div className="mb-10">
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-6">Key Metrics Monitored</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-gradient-to-br from-blue-500/10 to-blue-600/10 border border-blue-200 dark:border-blue-500/30 rounded-xl p-6">
                            <div className="flex items-start gap-4">
                                <span className="material-symbols-outlined text-2xl text-blue-600 dark:text-blue-400 flex-shrink-0">bolt</span>
                                <div>
                                    <h3 className="font-bold text-slate-900 dark:text-white mb-2">Total Energy Consumption</h3>
                                    <p className="text-sm text-slate-600 dark:text-[#9ca6ba]">Total electrical energy used in a given period, compared month to month and year to year.</p>
                                </div>
                            </div>
                        </div>

                        <div className="bg-gradient-to-br from-orange-500/10 to-orange-600/10 border border-orange-200 dark:border-orange-500/30 rounded-xl p-6">
                            <div className="flex items-start gap-4">
                                <span className="material-symbols-outlined text-2xl text-orange-600 dark:text-orange-400 flex-shrink-0">warning</span>
                                <div>
                                    <h3 className="font-bold text-slate-900 dark:text-white mb-2">Peak Demand</h3>
                                    <p className="text-sm text-slate-600 dark:text-[#9ca6ba]">The highest load drawn at any moment, important for capacity planning and managing peak costs.</p>
                                </div>
                            </div>
                        </div>

                        <div className="bg-gradient-to-br from-green-500/10 to-green-600/10 border border-green-200 dark:border-green-500/30 rounded-xl p-6">
                            <div className="flex items-start gap-4">
                                <span className="material-symbols-outlined text-2xl text-green-600 dark:text-green-400 flex-shrink-0">trending_up</span>
                                <div>
                                    <h3 className="font-bold text-slate-900 dark:text-white mb-2">Power Factor</h3>
                                    <p className="text-sm text-slate-600 dark:text-[#9ca6ba]">How efficiently power is used, with a target of 0.95 or higher to keep operation efficient and reduce reactive power costs.</p>
                                </div>
                            </div>
                        </div>

                        <div className="bg-gradient-to-br from-purple-500/10 to-purple-600/10 border border-purple-200 dark:border-purple-500/30 rounded-xl p-6">
                            <div className="flex items-start gap-4">
                                <span className="material-symbols-outlined text-2xl text-purple-600 dark:text-purple-400 flex-shrink-0">attach_money</span>
                                <div>
                                    <h3 className="font-bold text-slate-900 dark:text-white mb-2">Cost Estimate</h3>
                                    <p className="text-sm text-slate-600 dark:text-[#9ca6ba]">Projected electricity cost from the tariff and consumption pattern, to help forecast the operating budget.</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Report Types */}
                <div className="mb-10">
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-6">Report Types</h2>
                    <div className="space-y-3">
                        <div className="bg-white dark:bg-[#1e232e] border border-slate-200 dark:border-[#282e39] rounded-xl p-5 flex gap-4">
                            <span className="material-symbols-outlined text-2xl text-primary flex-shrink-0">calendar_today</span>
                            <div>
                                <h3 className="font-semibold text-slate-900 dark:text-white mb-1">Daily Report</h3>
                                <p className="text-sm text-slate-600 dark:text-[#9ca6ba]">Hourly consumption for each day, showing high and low load periods.</p>
                            </div>
                        </div>
                        <div className="bg-white dark:bg-[#1e232e] border border-slate-200 dark:border-[#282e39] rounded-xl p-5 flex gap-4">
                            <span className="material-symbols-outlined text-2xl text-primary flex-shrink-0">date_range</span>
                            <div>
                                <h3 className="font-semibold text-slate-900 dark:text-white mb-1">Weekly and Monthly Reports</h3>
                                <p className="text-sm text-slate-600 dark:text-[#9ca6ba]">Weekly and monthly consumption summaries with trend analysis and historical comparison.</p>
                            </div>
                        </div>
                        <div className="bg-white dark:bg-[#1e232e] border border-slate-200 dark:border-[#282e39] rounded-xl p-5 flex gap-4">
                            <span className="material-symbols-outlined text-2xl text-primary flex-shrink-0">domain</span>
                            <div>
                                <h3 className="font-semibold text-slate-900 dark:text-white mb-1">Per Building or Department Reports</h3>
                                <p className="text-sm text-slate-600 dark:text-[#9ca6ba]">Energy consumption broken down per building or department, for accountability and targeted savings.</p>
                            </div>
                        </div>
                        <div className="bg-white dark:bg-[#1e232e] border border-slate-200 dark:border-[#282e39] rounded-xl p-5 flex gap-4">
                            <span className="material-symbols-outlined text-2xl text-primary flex-shrink-0">download</span>
                            <div>
                                <h3 className="font-semibold text-slate-900 dark:text-white mb-1">Data Export (CSV and Excel)</h3>
                                <p className="text-sm text-slate-600 dark:text-[#9ca6ba]">Download building data as CSV or as an Excel file (.xlsx) for further analysis in a spreadsheet.</p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Visualization Types */}
                <div className="bg-white dark:bg-[#1e232e] border border-slate-200 dark:border-[#282e39] rounded-2xl p-8 md:p-10">
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-6">Data Visualization</h2>
                    <div className="space-y-4">
                        <div className="flex gap-4">
                            <div className="flex-shrink-0">
                                <span className="material-symbols-outlined text-2xl text-primary">bar_chart</span>
                            </div>
                            <div>
                                <h3 className="font-semibold text-slate-900 dark:text-white">Daily Consumption Chart</h3>
                                <p className="text-sm text-slate-600 dark:text-[#9ca6ba]">A bar chart of hourly energy consumption across the day, to spot peak hours.</p>
                            </div>
                        </div>
                        <div className="flex gap-4">
                            <div className="flex-shrink-0">
                                <span className="material-symbols-outlined text-2xl text-primary">trending_up</span>
                            </div>
                            <div>
                                <h3 className="font-semibold text-slate-900 dark:text-white">Consumption Trend</h3>
                                <p className="text-sm text-slate-600 dark:text-[#9ca6ba]">A line chart of long-term trends, to see how consumption patterns change over time.</p>
                            </div>
                        </div>
                        <div className="flex gap-4">
                            <div className="flex-shrink-0">
                                <span className="material-symbols-outlined text-2xl text-primary">pie_chart</span>
                            </div>
                            <div>
                                <h3 className="font-semibold text-slate-900 dark:text-white">Department Breakdown</h3>
                                <p className="text-sm text-slate-600 dark:text-[#9ca6ba]">A pie chart of each department or building share of energy consumption.</p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer Note */}
                <div className="mt-10 text-center">
                    <p className="text-sm text-slate-500 dark:text-[#9ca6ba]">
                        The Analytics page will show full data and reports once enough historical data has been collected from the campus meters.
                    </p>
                </div>
            </div>
        </main>
    );
}
