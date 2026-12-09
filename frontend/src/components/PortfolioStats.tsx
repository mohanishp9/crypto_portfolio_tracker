import { useState, useEffect } from "react";
import type { PortfolioStatsResponse } from "../types/portfolio.types";
import { CardSkeleton, InsightCardSkeleton } from "./common/Skeleton";
import { useCurrency } from "../context/CurrencyContext";
import { usePrivacy } from "../context/PrivacyContext";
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

interface PortfolioStatsProps {
    statsData?: PortfolioStatsResponse;
    isLoading?: boolean;
}

const accentFor = (value: number) => (value < 0 ? "text-negative" : "text-positive");

const MetricCard = ({
    label,
    value,
    caption,
    accentClass,
}: {
    label: string;
    value: string;
    caption: string;
    accentClass?: string;
}) => (
    <div className="p-5 bg-surface-secondary border border-border-primary rounded-sm flex flex-col justify-center group hover:bg-surface-tertiary transition-colors duration-300 h-full">
        <h3 className="text-xs font-medium text-text-tertiary mb-3">
            {label}
        </h3>
        <p className={`font-mono text-3xl font-semibold tracking-tight ${accentClass ?? "text-text-primary"}`}>
            {value}
        </p>
        <span className="mt-3 block text-xs text-text-tertiary group-hover:text-text-secondary transition-colors">
            {caption}
        </span>
    </div>
);

const InsightCard = ({
    title,
    holding,
    value,
}: {
    title: string;
    holding?: { coinName: string; coinSymbol: string } | null;
    value: string;
}) => (
    <div className="p-5 bg-surface-secondary border border-border-primary rounded-sm h-full">
        <p className="text-xs font-medium text-text-tertiary mb-4">{title}</p>
        <div className="font-semibold text-xl text-text-primary">
            {holding?.coinName ?? "Waiting for data"}
        </div>
        <div className="text-xs text-text-tertiary font-mono mt-1">
            {holding?.coinSymbol ?? "N/A"}
        </div>
        <div className="text-sm text-text-secondary mt-4 font-medium">{value}</div>
    </div>
);

const DEFAULT_STATS_ORDER = [
    "totalValue",
    "totalInvestment",
    "netProfitLoss",
    "unrealizedPnL",
    "realizedPnL",
    "totalROI",
    "largestHolding",
    "bestPerformer",
    "watchConcentration"
];

const PortfolioStats = ({ statsData, isLoading }: PortfolioStatsProps) => {
    const [statsOrder, setStatsOrder] = useState<string[]>(DEFAULT_STATS_ORDER);
    const { formatMoney } = useCurrency();
    const { maskValue } = usePrivacy();

    useEffect(() => {
        const saved = localStorage.getItem("stats_layout");
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed) && parsed.length === DEFAULT_STATS_ORDER.length) {
                    setStatsOrder(parsed);
                }
            } catch (e) {}
        }

        const onReset = () => setStatsOrder(DEFAULT_STATS_ORDER);
        window.addEventListener("cyphersight:reset-layout", onReset);
        return () => window.removeEventListener("cyphersight:reset-layout", onReset);
    }, []);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        if (over && active.id !== over.id) {
            setStatsOrder((items) => {
                const oldIndex = items.indexOf(String(active.id));
                const newIndex = items.indexOf(String(over.id));
                const newOrder = arrayMove(items, oldIndex, newIndex);
                localStorage.setItem("stats_layout", JSON.stringify(newOrder));
                return newOrder;
            });
        }
    };

    if (isLoading) {
        return (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
                <CardSkeleton />
                <CardSkeleton />
                <CardSkeleton />
                <CardSkeleton />
                <CardSkeleton />
                <CardSkeleton />
                <InsightCardSkeleton />
                <InsightCardSkeleton />
                <InsightCardSkeleton />
            </div>
        );
    }

    const insights = statsData?.insights;
    const profitLoss = statsData?.profitLoss ?? 0;

    const renderWidget = (id: string) => {
        switch (id) {
            case "totalValue":
                return (
                    <SortableDashboardWidget key="totalValue" id="totalValue">
                        <MetricCard
                            label="Total Value"
                            value={maskValue(formatMoney(statsData?.currentValue ?? 0))}
                            caption="Portfolio worth"
                        />
                    </SortableDashboardWidget>
                );
            case "totalInvestment":
                return (
                    <SortableDashboardWidget key="totalInvestment" id="totalInvestment">
                        <MetricCard
                            label="Total Investment"
                            value={maskValue(formatMoney(statsData?.investment ?? 0))}
                            caption="Active capital cost"
                        />
                    </SortableDashboardWidget>
                );
            case "netProfitLoss":
                return (
                    <SortableDashboardWidget key="netProfitLoss" id="netProfitLoss">
                        <MetricCard
                            label="Net Profit / Loss"
                            value={maskValue(formatMoney(profitLoss, { signed: true }))}
                            caption="Total performance"
                            accentClass={accentFor(profitLoss)}
                        />
                    </SortableDashboardWidget>
                );
            case "unrealizedPnL":
                return (
                    <SortableDashboardWidget key="unrealizedPnL" id="unrealizedPnL">
                        <MetricCard
                            label="Unrealized PnL"
                            value={maskValue(formatMoney(statsData?.unrealizedProfit ?? 0, { signed: true }))}
                            caption="Paper gains / losses"
                            accentClass={accentFor(statsData?.unrealizedProfit ?? 0)}
                        />
                    </SortableDashboardWidget>
                );
            case "realizedPnL":
                return (
                    <SortableDashboardWidget key="realizedPnL" id="realizedPnL">
                        <MetricCard
                            label="Realized PnL"
                            value={maskValue(formatMoney(statsData?.realizedProfit ?? 0, { signed: true }))}
                            caption="Locked-in gains / losses"
                            accentClass={accentFor(statsData?.realizedProfit ?? 0)}
                        />
                    </SortableDashboardWidget>
                );
            case "totalROI":
                return (
                    <SortableDashboardWidget key="totalROI" id="totalROI">
                        <MetricCard
                            label="Total ROI"
                            value={`${(statsData?.profitPercentage ?? 0) >= 0 ? "+" : ""}${(statsData?.profitPercentage ?? 0).toFixed(2)}%`}
                            caption="Since inception"
                            accentClass={accentFor(statsData?.profitPercentage ?? 0)}
                        />
                    </SortableDashboardWidget>
                );
            case "largestHolding":
                return (
                    <SortableDashboardWidget key="largestHolding" id="largestHolding">
                        <InsightCard
                            title="Largest Holding"
                            holding={insights?.largestHolding}
                            value={insights?.largestHolding ? `${insights.largestHolding.allocationPercent.toFixed(1)}% of portfolio` : "Your biggest position will show here."}
                        />
                    </SortableDashboardWidget>
                );
            case "bestPerformer":
                return (
                    <SortableDashboardWidget key="bestPerformer" id="bestPerformer">
                        <InsightCard
                            title="Best Performer"
                            holding={insights?.bestPerformer}
                            value={insights?.bestPerformer ? `${insights.bestPerformer.totalReturn >= 0 ? "+" : ""}${insights.bestPerformer.totalReturn.toFixed(2)}% total return` : "Your strongest winner will show here."}
                        />
                    </SortableDashboardWidget>
                );
            case "watchConcentration":
                return (
                    <SortableDashboardWidget key="watchConcentration" id="watchConcentration">
                        <InsightCard
                            title="Watch Concentration"
                            holding={insights?.worstPerformer}
                            value={`Top holding dominance ${insights?.topHoldingDominance?.toFixed(1) ?? "0.0"}%`}
                        />
                    </SortableDashboardWidget>
                );
            default:
                return null;
        }
    };

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
        >
            <SortableContext items={statsOrder} strategy={rectSortingStrategy}>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
                    {statsOrder.map((id) => renderWidget(id))}
                </div>
            </SortableContext>
        </DndContext>
    );
};

export default PortfolioStats;
