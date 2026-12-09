import { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import type { RootState } from "../app/store";
import { useGetPortfolioAnalyticsQuery } from "../services/portfolioApi";
import { TableRowSkeleton } from "./common/Skeleton";
import { ChevronDown, ChevronUp } from "lucide-react";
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
import { SortableMetricCard } from "./SortableMetricCard";
import { useCurrency } from "../context/CurrencyContext";
import { usePrivacy } from "../context/PrivacyContext";

const DEFAULT_ORDER = ["sharpe", "drawdown", "volatility", "extremes"];

const PortfolioAnalytics = () => {
    const activePortfolioId = useSelector((state: RootState) => state.portfolio.activePortfolioId);
    const { data, isLoading } = useGetPortfolioAnalyticsQuery(activePortfolioId);
    const { formatMoney } = useCurrency();
    const { maskValue } = usePrivacy();
    const [isOpen, setIsOpen] = useState(false);
    const [cardOrder, setCardOrder] = useState<string[]>(DEFAULT_ORDER);

    useEffect(() => {
        const savedOrder = localStorage.getItem("portfolio_metrics_layout");
        if (savedOrder) {
            try {
                const parsed = JSON.parse(savedOrder);
                if (Array.isArray(parsed) && parsed.length === DEFAULT_ORDER.length) {
                    setCardOrder(parsed);
                }
            } catch (e) {
                console.error("Failed to parse saved layout", e);
            }
        }
        const onReset = () => setCardOrder(DEFAULT_ORDER);
        window.addEventListener("cyphersight:reset-layout", onReset);
        return () => window.removeEventListener("cyphersight:reset-layout", onReset);
    }, []);

    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 5,
            },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;

        if (over && active.id !== over.id) {
            setCardOrder((items) => {
                const oldIndex = items.indexOf(String(active.id));
                const newIndex = items.indexOf(String(over.id));

                const newOrder = arrayMove(items, oldIndex, newIndex);
                localStorage.setItem("portfolio_metrics_layout", JSON.stringify(newOrder));
                return newOrder;
            });
        }
    };

    if (isLoading) {
        return (
            <div className="mt-8 bg-surface-secondary border border-border-primary rounded-sm overflow-hidden shadow-sm">
                <div className="p-6 bg-surface-secondary border-b border-border-primary">
                    <p className="text-xs font-medium text-text-tertiary mb-2">
                        Aggregated Data
                    </p>
                    <h3 className="font-semibold text-lg text-text-primary tracking-tight flex items-center gap-2">
                        MongoDB <span className="font-normal text-text-tertiary italic">Aggregation Pipeline Analytics</span>
                    </h3>
                </div>
                <div className="p-6 overflow-x-auto custom-scrollbar">
                    <table className="min-w-full">
                        <thead>
                            <tr className="border-b border-border-primary">
                                {["Asset", "Tx Count", "Total Bought", "Total Sold", "Net Position", "Avg Buy Price", "Avg Sell Price", "Traded Period"].map((h) => (
                                    <th
                                        key={h}
                                        className="px-4 py-3 text-right text-xs font-medium text-text-tertiary  first:text-left"
                                    >
                                        {h}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            <TableRowSkeleton columnsCount={8} />
                            <TableRowSkeleton columnsCount={8} />
                            <TableRowSkeleton columnsCount={8} />
                        </tbody>
                    </table>
                </div>
            </div>
        );
    }

    const items = data?.analytics || [];
    const metrics = data?.performanceMetrics;

    if (items.length === 0) {
        return null;
    }

    const renderCard = (id: string) => {
        if (!metrics) return null;
        switch (id) {
            case "sharpe":
                return (
                    <SortableMetricCard
                        key="sharpe"
                        id="sharpe"
                        title="Sharpe Ratio"
                        value={
                            <p className={`text-2xl font-semibold tracking-tight ${metrics.sharpeRatio >= 1 ? 'text-positive' : metrics.sharpeRatio > 0 ? 'text-text-primary' : 'text-negative'}`}>
                                {metrics.sharpeRatio.toFixed(2)}
                            </p>
                        }
                        description="Risk-adjusted return"
                    />
                );
            case "drawdown":
                return (
                    <SortableMetricCard
                        key="drawdown"
                        id="drawdown"
                        title="Max Drawdown"
                        value={
                            <p className="text-2xl font-semibold tracking-tight text-negative">
                                -{metrics.maxDrawdown.toFixed(2)}%
                            </p>
                        }
                        description="Peak-to-trough drop"
                    />
                );
            case "volatility":
                return (
                    <SortableMetricCard
                        key="volatility"
                        id="volatility"
                        title="Volatility"
                        value={
                            <p className="text-2xl font-semibold tracking-tight text-accent">
                                {metrics.volatility.toFixed(2)}%
                            </p>
                        }
                        description="Annualized std dev"
                    />
                );
            case "extremes":
                return (
                    <SortableMetricCard
                        key="extremes"
                        id="extremes"
                        title="Best / Worst Day"
                        value={
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <p className="text-base sm:text-lg font-semibold tracking-tight text-positive">+{metrics.bestDay.toFixed(2)}%</p>
                                <span className="text-text-tertiary">/</span>
                                <p className="text-base sm:text-lg font-semibold tracking-tight text-negative">{metrics.worstDay.toFixed(2)}%</p>
                            </div>
                        }
                        description="Single period extremes"
                    />
                );
            default:
                return null;
        }
    };

    return (
        <div className="mt-8 space-y-6">
            {metrics && (
                <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragEnd={handleDragEnd}
                >
                    <SortableContext
                        items={cardOrder}
                        strategy={rectSortingStrategy}
                    >
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            {cardOrder.map(id => renderCard(id))}
                        </div>
                    </SortableContext>
                </DndContext>
            )}

            <div className="bg-surface-secondary border border-border-primary rounded-sm overflow-hidden shadow-sm transition-all duration-300">
                <button
                    type="button"
                    onClick={() => setIsOpen(!isOpen)}
                    className="w-full flex items-center justify-between p-6 bg-surface-secondary hover:bg-surface-tertiary/80 transition-colors text-left focus:outline-none"
                >
                    <div>
                        <p className="text-xs font-medium text-accent mb-2 font-semibold">
                            Aggregated Data
                        </p>
                        <h3 className="font-semibold text-lg text-text-primary tracking-tight flex items-center gap-2">
                            MongoDB <span className="font-normal text-text-tertiary italic">Pipeline Analytics</span>
                        </h3>
                    </div>
                    <div className="text-text-tertiary hover:text-text-secondary transition-colors flex items-center gap-2 text-sm font-medium">
                        {isOpen ? "Collapse" : "Expand"}
                        {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </div>
                </button>

                {isOpen && (
                    <div className="overflow-x-auto custom-scrollbar border-t border-border-primary bg-surface-primary/50">
                        <table className="min-w-full">
                            <thead>
                                <tr className="border-b border-border-primary">
                                    {["Asset", "Tx Count", "Total Bought", "Total Sold", "Net Position", "Avg Buy Price", "Avg Sell Price", "Traded Period"].map((h) => (
                                        <th
                                            key={h}
                                            className="px-5 py-3 text-right text-xs font-semibold text-text-tertiary   first:text-left"
                                        >
                                            {h}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border-primary/50">
                                {items.map((item) => {
                                    const firstDate = new Date(item.firstTransaction).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "2-digit" });
                                    const lastDate = new Date(item.lastTransaction).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "2-digit" });
                                    return (
                                        <tr
                                            key={item.coinId}
                                            className="hover:bg-surface-tertiary transition-colors duration-150"
                                        >
                                            <td className="px-5 py-4 whitespace-nowrap text-left">
                                                <div className="font-medium text-sm text-text-primary">
                                                    {item.coinName}
                                                </div>
                                                <div className="text-xs font-mono text-text-tertiary  mt-0.5">
                                                    {item.coinSymbol}
                                                </div>
                                            </td>
                                            <td className="px-5 py-4 whitespace-nowrap text-right font-mono text-sm text-text-secondary">
                                                {item.transactionCount}
                                            </td>
                                            <td className="px-5 py-4 whitespace-nowrap text-right">
                                                <div className="font-mono text-sm text-text-secondary">{maskValue(item.totalBought.toLocaleString(undefined, { maximumFractionDigits: 4 }))}</div>
                                                <div className="text-xs font-mono text-text-tertiary mt-1">{maskValue(formatMoney(item.totalBuyValue, { minimumFractionDigits: 2, maximumFractionDigits: 2 }))}</div>
                                            </td>
                                            <td className="px-5 py-4 whitespace-nowrap text-right">
                                                <div className="font-mono text-sm text-text-secondary">{maskValue(item.totalSold.toLocaleString(undefined, { maximumFractionDigits: 4 }))}</div>
                                                <div className="text-xs font-mono text-text-tertiary mt-1">{maskValue(formatMoney(item.totalSellValue, { minimumFractionDigits: 2, maximumFractionDigits: 2 }))}</div>
                                            </td>
                                            <td className="px-5 py-4 whitespace-nowrap text-right font-mono text-sm font-medium">
                                                <span className={item.netQuantity > 0 ? "text-positive" : item.netQuantity === 0 ? "text-text-tertiary" : "text-negative"}>
                                                    {maskValue(item.netQuantity.toLocaleString(undefined, { maximumFractionDigits: 4 }))}
                                                </span>
                                            </td>
                                            <td className="px-5 py-4 whitespace-nowrap text-right font-mono text-sm text-text-secondary">
                                                {maskValue(formatMoney(item.avgBuyPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 }))}
                                            </td>
                                            <td className="px-5 py-4 whitespace-nowrap text-right font-mono text-sm text-text-secondary">
                                                {item.totalSold > 0 ? maskValue(formatMoney(item.avgSellPrice, { minimumFractionDigits: 2, maximumFractionDigits: 2 })) : "N/A"}
                                            </td>
                                            <td className="px-5 py-4 whitespace-nowrap text-right text-xs text-text-tertiary font-mono">
                                                {firstDate} - {lastDate}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default PortfolioAnalytics;
