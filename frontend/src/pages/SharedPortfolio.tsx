import { Link, useParams } from "react-router-dom";
import { Activity, EyeOff, ArrowRight } from "lucide-react";
import {
    Area,
    AreaChart,
    CartesianGrid,
    Cell,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { useGetPublicPortfolioQuery } from "../services/portfolioApi";
import { useCurrency } from "../context/CurrencyContext";

const COLORS = ["#2962ff", "#089981", "#5b9cf6", "#faa005", "#f23645"];

const SharedPortfolio = () => {
    const { shareId = "" } = useParams<{ shareId: string }>();
    const { data, isLoading, error } = useGetPublicPortfolioQuery(shareId, { skip: !shareId });
    const { formatMoney } = useCurrency();

    if (isLoading) {
        return (
            <div className="min-h-screen bg-surface-primary flex items-center justify-center px-4">
                <p className="text-sm text-text-tertiary animate-pulse">Loading shared portfolio...</p>
            </div>
        );
    }

    if (error || !data) {
        return (
            <div className="min-h-screen bg-surface-primary flex flex-col items-center justify-center px-4 text-center">
                <div className="p-8 bg-surface-secondary border border-border-primary rounded-sm max-w-md w-full">
                    <h2 className="text-lg font-semibold text-text-primary">Portfolio unavailable</h2>
                    <p className="text-xs text-text-secondary mt-2">
                        This shared link may have been disabled or reset by its owner.
                    </p>
                    <Link
                        to="/"
                        className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
                    >
                        Visit CypherSight <ArrowRight size={13} />
                    </Link>
                </div>
            </div>
        );
    }

    const allocationData = data.portfolio.slice(0, 5).map((h) => ({
        name: h.coinSymbol.toUpperCase(),
        value: Number(h.allocationPercent.toFixed(2)),
    }));

    const chartData = data.chart.map((pt) => ({
        ...pt,
        label: new Date(pt.capturedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    }));

    return (
        <div className="min-h-screen bg-surface-primary">
            <header className="border-b border-border-primary bg-surface-primary">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
                    <Link to="/" className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-md bg-accent-subtle border border-accent/20 flex items-center justify-center">
                            <Activity className="text-accent" size={16} />
                        </div>
                        <span className="text-lg font-semibold text-text-primary tracking-tight">CypherSight</span>
                    </Link>
                    <Link
                        to="/register"
                        className="text-xs font-semibold px-3 py-1.5 bg-accent text-white rounded-sm hover:bg-accent-hover transition-colors"
                    >
                        Track Your Portfolio
                    </Link>
                </div>
            </header>

            <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
                <div className="p-6 bg-surface-secondary border border-border-primary rounded-sm flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <p className="text-xs font-medium text-accent">Public Read-Only Snapshot</p>
                        <h1 className="text-2xl font-bold text-text-primary tracking-tight mt-1">
                            {data.ownerName}&apos;s Portfolio
                        </h1>
                        {data.hideBalances && (
                            <p className="text-xs text-text-tertiary mt-2 inline-flex items-center gap-1.5">
                                <EyeOff size={12} /> Exact balances hidden by owner (allocation &amp; ROI mode)
                            </p>
                        )}
                    </div>
                    <div className="flex items-center gap-6">
                        {!data.hideBalances && typeof data.currentValue === "number" && (
                            <div className="text-right">
                                <div className="text-xs text-text-tertiary">Total Value</div>
                                <div className="font-mono text-2xl font-semibold text-text-primary">
                                    {formatMoney(data.currentValue)}
                                </div>
                            </div>
                        )}
                        <div className="text-right">
                            <div className="text-xs text-text-tertiary">Total ROI</div>
                            <div
                                className={`font-mono text-2xl font-semibold ${
                                    data.profitPercentage >= 0 ? "text-positive" : "text-negative"
                                }`}
                            >
                                {data.profitPercentage >= 0 ? "+" : ""}
                                {data.profitPercentage.toFixed(2)}%
                            </div>
                        </div>
                    </div>
                </div>

                {/* Charts */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="p-6 bg-surface-secondary border border-border-primary rounded-sm">
                        <h3 className="font-semibold text-base text-text-primary">Portfolio Mix</h3>
                        <div className="h-64 mt-4">
                            {allocationData.length > 0 ? (
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={allocationData}
                                            dataKey="value"
                                            nameKey="name"
                                            innerRadius={60}
                                            outerRadius={90}
                                            paddingAngle={3}
                                            stroke="none"
                                        >
                                            {allocationData.map((entry, idx) => (
                                                <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
                                            ))}
                                        </Pie>
                                        <Tooltip formatter={(val: number) => `${val.toFixed(2)}%`} />
                                    </PieChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="h-full flex items-center justify-center text-xs text-text-tertiary">
                                    No active holdings.
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="p-6 bg-surface-secondary border border-border-primary rounded-sm">
                        <h3 className="font-semibold text-base text-text-primary">
                            {data.hideBalances ? "Cumulative Return (%)" : "Value Over Time"}
                        </h3>
                        <div className="h-64 mt-4">
                            {chartData.length > 0 ? (
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={chartData}>
                                        <CartesianGrid stroke="var(--border-primary)" strokeDasharray="3 3" vertical={false} />
                                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--text-tertiary)" }} axisLine={false} tickLine={false} />
                                        <YAxis
                                            tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                                            axisLine={false}
                                            tickLine={false}
                                            tickFormatter={(v) =>
                                                data.hideBalances ? `${v}%` : formatMoney(Number(v), { compact: true })
                                            }
                                        />
                                        <Tooltip
                                            formatter={(v: number) =>
                                                data.hideBalances ? [`${v.toFixed(2)}%`, "Return"] : [formatMoney(v), "Value"]
                                            }
                                        />
                                        <Area
                                            type="monotone"
                                            dataKey={data.hideBalances ? "returnPct" : "currentValue"}
                                            stroke="#2962ff"
                                            fill="#2962ff"
                                            fillOpacity={0.15}
                                            strokeWidth={2}
                                        />
                                    </AreaChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="h-full flex items-center justify-center text-xs text-text-tertiary">
                                    No performance snapshots yet.
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Holdings Table */}
                <div className="bg-surface-secondary border border-border-primary rounded-sm overflow-hidden">
                    <div className="p-5 border-b border-border-primary">
                        <h3 className="font-semibold text-base text-text-primary">Holdings Breakdown</h3>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="min-w-full text-sm">
                            <thead className="border-b border-border-primary text-xs text-text-tertiary bg-surface-primary/50">
                                <tr>
                                    <th className="px-5 py-3 text-left font-medium">Asset</th>
                                    <th className="px-5 py-3 text-right font-medium">Price</th>
                                    <th className="px-5 py-3 text-right font-medium">Allocation</th>
                                    {!data.hideBalances && <th className="px-5 py-3 text-right font-medium">Value</th>}
                                    <th className="px-5 py-3 text-right font-medium">Return</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border-primary/50">
                                {data.portfolio.map((h) => (
                                    <tr key={h.coinId}>
                                        <td className="px-5 py-3 font-medium text-text-primary">
                                            {h.coinName}{" "}
                                            <span className="font-mono text-xs text-text-tertiary uppercase">
                                                {h.coinSymbol}
                                            </span>
                                        </td>
                                        <td className="px-5 py-3 text-right font-mono text-text-secondary">
                                            {formatMoney(h.currentPrice)}
                                        </td>
                                        <td className="px-5 py-3 text-right font-mono text-text-secondary">
                                            {h.allocationPercent.toFixed(1)}%
                                        </td>
                                        {!data.hideBalances && (
                                            <td className="px-5 py-3 text-right font-mono text-text-primary">
                                                {typeof h.value === "number" ? formatMoney(h.value) : "—"}
                                            </td>
                                        )}
                                        <td
                                            className={`px-5 py-3 text-right font-mono font-medium ${
                                                h.totalReturn >= 0 ? "text-positive" : "text-negative"
                                            }`}
                                        >
                                            {h.totalReturn >= 0 ? "+" : ""}
                                            {h.totalReturn.toFixed(2)}%
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </main>
        </div>
    );
};

export default SharedPortfolio;
