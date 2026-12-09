import { useState, useMemo, useEffect } from "react";
import {
    Area,
    AreaChart,
    CartesianGrid,
    Line,
    LineChart,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
    Cell,
    Legend,
} from "recharts";
import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    type DragEndEvent,
} from "@dnd-kit/core";
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    rectSortingStrategy,
} from "@dnd-kit/sortable";
import { SortableDashboardWidget } from "./SortableDashboardWidget";
import type { PortfolioStatsResponse } from "../types/portfolio.types";
import { ChartSkeleton } from "./common/Skeleton";
import { useCurrency } from "../context/CurrencyContext";
import { usePrivacy } from "../context/PrivacyContext";
import { useGetCoinChartQuery } from "../services/portfolioApi";

// TradingView Financial Palette: Action Blue, Teal Positive, Cyan, Amber, Negative Red
const colors = ["#2962ff", "#089981", "#5b9cf6", "#faa005", "#f23645"];

const PortfolioCharts = ({ statsData, isLoading }: { statsData?: PortfolioStatsResponse; isLoading?: boolean }) => {
    const { formatMoney } = useCurrency();
    const { maskValue } = usePrivacy();
    const [perfMode, setPerfMode] = useState<"value" | "benchmark">("value");
    const [chartOrder, setChartOrder] = useState<string[]>(() => {
        try {
            const saved = localStorage.getItem("charts_layout");
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed) && parsed.length === 2) return parsed;
            }
        } catch {
            // Ignore parse error
        }
        return ["allocation", "performance"];
    });

    const { data: btcChartData, isFetching: btcLoading } = useGetCoinChartQuery(
        { coinId: "bitcoin", days: 30 },
        { skip: perfMode !== "benchmark" }
    );

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    useEffect(() => {
        const onReset = () => setChartOrder(["allocation", "performance"]);
        window.addEventListener("cyphersight:reset-layout", onReset);
        return () => window.removeEventListener("cyphersight:reset-layout", onReset);
    }, []);

    const chartData = useMemo(
        () =>
            (statsData?.chart ?? []).map((point) => ({
                ...point,
                label: new Date(point.capturedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
            })),
        [statsData?.chart]
    );

    const benchmarkData = useMemo(() => {
        const btcPrices = btcChartData?.prices ?? [];
        if (chartData.length < 2 || btcPrices.length === 0) return [];

        const firstVal = chartData[0].currentValue;
        if (firstVal <= 0) return [];

        const findClosestBtcPrice = (targetMs: number) => {
            let best = btcPrices[0];
            let bestDiff = Math.abs(btcPrices[0].timestamp - targetMs);
            for (const p of btcPrices) {
                const diff = Math.abs(p.timestamp - targetMs);
                if (diff < bestDiff) {
                    best = p;
                    bestDiff = diff;
                }
            }
            return best.price;
        };

        const firstBtc = findClosestBtcPrice(new Date(chartData[0].capturedAt).getTime());
        if (firstBtc <= 0) return [];

        return chartData.map((point) => {
            const pointMs = new Date(point.capturedAt).getTime();
            const btcPrice = findClosestBtcPrice(pointMs);
            return {
                label: point.label,
                portfolioPct: Number((((point.currentValue - firstVal) / firstVal) * 100).toFixed(2)),
                btcPct: Number((((btcPrice - firstBtc) / firstBtc) * 100).toFixed(2)),
            };
        });
    }, [chartData, btcChartData]);

    const formatChartCurrency = (value: number) =>
        maskValue(formatMoney(value, { compact: true, minimumFractionDigits: 0, maximumFractionDigits: 0 }));

    if (isLoading) {
        return (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mt-8">
                <ChartSkeleton />
                <ChartSkeleton />
            </div>
        );
    }

    const allocationData = (statsData?.portfolio ?? []).slice(0, 5).map((item) => ({
        name: item.coinSymbol.toUpperCase(),
        value: Number(item.allocationPercent.toFixed(2)),
    }));

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        if (over && active.id !== over.id) {
            setChartOrder((items) => {
                const oldIndex = items.indexOf(String(active.id));
                const newIndex = items.indexOf(String(over.id));
                const newOrder = arrayMove(items, oldIndex, newIndex);
                localStorage.setItem("charts_layout", JSON.stringify(newOrder));
                return newOrder;
            });
        }
    };

    const renderChart = (id: string) => {
        if (id === "allocation") {
            return (
                <SortableDashboardWidget key="allocation" id="allocation">
                    <div className="p-6 bg-surface-secondary border border-border-primary rounded-sm shadow-sm h-full">
                        <p className="text-xs font-medium text-text-tertiary">
                            Allocation
                        </p>
                        <h3 className="font-semibold text-lg text-text-primary tracking-tight mt-2">
                            Portfolio Mix
                        </h3>
                        <div className="h-72 mt-6">
                            {allocationData.length > 0 ? (
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie 
                                            data={allocationData} 
                                            dataKey="value" 
                                            nameKey="name" 
                                            innerRadius={70} 
                                            outerRadius={100} 
                                            paddingAngle={3}
                                            stroke="none"
                                        >
                                            {allocationData.map((entry, index) => (
                                                <Cell key={entry.name} fill={colors[index % colors.length]} />
                                            ))}
                                        </Pie>
                                        <Tooltip 
                                            formatter={(value: number) => `${value.toFixed(2)}%`}
                                            contentStyle={{ backgroundColor: 'var(--color-surface-primary)', borderColor: 'var(--color-border-primary)', color: 'var(--color-text-primary)', borderRadius: '4px' }}
                                            itemStyle={{ color: 'var(--color-text-primary)' }}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="h-full flex items-center justify-center text-sm text-text-tertiary">
                                    Allocation appears after your first holding.
                                </div>
                            )}
                        </div>
                    </div>
                </SortableDashboardWidget>
            );
        } else {
            return (
                <SortableDashboardWidget key="performance" id="performance">
                    <div className="p-6 bg-surface-secondary border border-border-primary rounded-sm shadow-sm h-full">
                        <div className="flex items-start justify-between gap-2">
                            <div>
                                <p className="text-xs font-medium text-text-tertiary">
                                    Performance
                                </p>
                                <h3 className="font-semibold text-lg text-text-primary tracking-tight mt-2">
                                    {perfMode === "value" ? "Value Over Time" : "Return vs Bitcoin (BTC)"}
                                </h3>
                            </div>
                            <div className="flex items-center bg-surface-primary border border-border-primary rounded-sm p-0.5 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setPerfMode("value")}
                                    className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors ${
                                        perfMode === "value"
                                            ? "bg-accent text-white"
                                            : "text-text-tertiary hover:text-text-primary"
                                    }`}
                                >
                                    Value
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPerfMode("benchmark")}
                                    className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors ${
                                        perfMode === "benchmark"
                                            ? "bg-accent text-white"
                                            : "text-text-tertiary hover:text-text-primary"
                                    }`}
                                >
                                    % vs BTC
                                </button>
                            </div>
                        </div>
                        <div className="h-72 mt-6 overflow-x-auto custom-scrollbar">
                            {perfMode === "benchmark" ? (
                                btcLoading ? (
                                    <div className="h-full flex items-center justify-center text-sm text-text-tertiary animate-pulse">
                                        Loading Bitcoin benchmark...
                                    </div>
                                ) : benchmarkData.length >= 2 ? (
                                    <div className="min-w-[550px] h-full">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <LineChart data={benchmarkData}>
                                                <CartesianGrid stroke="var(--border-primary)" strokeDasharray="3 3" vertical={false} />
                                                <XAxis
                                                    dataKey="label"
                                                    stroke="var(--text-tertiary)"
                                                    tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                                                    axisLine={false}
                                                    tickLine={false}
                                                    dy={10}
                                                />
                                                <YAxis
                                                    stroke="var(--text-tertiary)"
                                                    tick={{ fontSize: 11, fill: "var(--text-tertiary)" }}
                                                    tickFormatter={(val) => `${Number(val) >= 0 ? "+" : ""}${val}%`}
                                                    axisLine={false}
                                                    tickLine={false}
                                                    dx={-10}
                                                />
                                                <Tooltip
                                                    formatter={(val: number, name: string) => [
                                                        `${val >= 0 ? "+" : ""}${val.toFixed(2)}%`,
                                                        name === "portfolioPct" ? "Your Portfolio" : "Bitcoin (BTC)",
                                                    ]}
                                                    contentStyle={{
                                                        backgroundColor: "var(--color-surface-primary)",
                                                        borderColor: "var(--color-border-primary)",
                                                        color: "var(--color-text-primary)",
                                                        borderRadius: "4px",
                                                    }}
                                                />
                                                <Legend
                                                    formatter={(value) => (value === "portfolioPct" ? "Your Portfolio" : "Bitcoin (BTC)")}
                                                    wrapperStyle={{ fontSize: "12px" }}
                                                />
                                                <Line
                                                    type="monotone"
                                                    dataKey="portfolioPct"
                                                    stroke="#2962ff"
                                                    strokeWidth={2}
                                                    dot={false}
                                                />
                                                <Line
                                                    type="monotone"
                                                    dataKey="btcPct"
                                                    stroke="#f59e0b"
                                                    strokeWidth={2}
                                                    strokeDasharray="4 4"
                                                    dot={false}
                                                />
                                            </LineChart>
                                        </ResponsiveContainer>
                                    </div>
                                ) : (
                                    <div className="h-full flex items-center justify-center text-sm text-text-tertiary text-center px-4">
                                        At least 2 portfolio snapshots are needed to benchmark against BTC.
                                    </div>
                                )
                            ) : chartData.length > 0 ? (
                                <div className="min-w-[550px] h-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart data={chartData}>
                                        <defs>
                                            <linearGradient id="portfolioValue" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#2962ff" stopOpacity={0.35} />
                                                <stop offset="95%" stopColor="#2962ff" stopOpacity={0} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid stroke="var(--border-primary)" strokeDasharray="3 3" vertical={false} />
                                        <XAxis 
                                            dataKey="label" 
                                            stroke="var(--text-tertiary)" 
                                            tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }} 
                                            axisLine={false}
                                            tickLine={false}
                                            dy={10}
                                        />
                                        <YAxis 
                                            stroke="var(--text-tertiary)" 
                                            tick={{ fontSize: 11, fill: 'var(--text-tertiary)' }} 
                                            tickFormatter={formatChartCurrency} 
                                            axisLine={false}
                                            tickLine={false}
                                            dx={-10}
                                        />
                                        <Tooltip 
                                            formatter={(value: number) => maskValue(formatMoney(value))}
                                            contentStyle={{ backgroundColor: 'var(--color-surface-primary)', borderColor: 'var(--color-border-primary)', color: 'var(--color-text-primary)', borderRadius: '4px' }}
                                            itemStyle={{ color: '#2962ff', fontWeight: 600 }}
                                        />
                                        <Area 
                                            type="monotone" 
                                            dataKey="currentValue" 
                                            stroke="#2962ff" 
                                            strokeWidth={2}
                                            fillOpacity={1} 
                                            fill="url(#portfolioValue)" 
                                        />
                                    </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            ) : (
                                <div className="h-full flex items-center justify-center text-sm text-text-tertiary">
                                    Snapshot history will accumulate as you keep using the dashboard.
                                </div>
                            )}
                        </div>
                    </div>
                </SortableDashboardWidget>
            );
        }
    };

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
        >
            <SortableContext items={chartOrder} strategy={rectSortingStrategy}>
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mt-8">
                    {chartOrder.map((id) => renderChart(id))}
                </div>
            </SortableContext>
        </DndContext>
    );
};

export default PortfolioCharts;
