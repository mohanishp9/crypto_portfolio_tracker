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
    variant?: "overview" | "insights";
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
        <h3 className="text-xs font-medium text-text-tertiary mb-2.5">{label}</h3>
        <p className={`font-mono text-2xl sm:text-3xl font-semibold tracking-tight ${accentClass ?? "text-text-primary"}`}>
            {value}
        </p>
        <span className="mt-2.5 block text-xs text-text-tertiary group-hover:text-text-secondary transition-colors truncate" title={caption}>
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
        <p className="text-xs font-medium text-text-tertiary mb-3">{title}</p>
        <div className="font-semibold text-lg text-text-primary">
            {holding?.coinName ?? "Waiting for data"}
        </div>
        <div className="text-xs text-text-tertiary font-mono mt-0.5 uppercase">
            {holding?.coinSymbol ?? "N/A"}
        </div>
        <div className="text-sm text-text-secondary mt-3 font-medium">{value}</div>
    </div>
);

const DEFAULT_OVERVIEW_ORDER = ["totalValue", "totalInvestment", "netProfitLoss", "totalROI"];

const PortfolioStats = ({ statsData, isLoading, variant = "overview" }: PortfolioStatsProps) => {
    const { formatMoney } = useCurrency();
    const { maskValue } = usePrivacy();

    const [statsOrder, setStatsOrder] = useState<string[]>(() => {
        try {
            const saved = localStorage.getItem("stats_overview_layout");
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed) && parsed.length === DEFAULT_OVERVIEW_ORDER.length) {
                    return parsed;
                }
            }
        } catch {
            // Ignore parse errors
        }
        return DEFAULT_OVERVIEW_ORDER;
    });

    useEffect(() => {
        const onReset = () => setStatsOrder(DEFAULT_OVERVIEW_ORDER);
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
                try {
                    localStorage.setItem("stats_overview_layout", JSON.stringify(newOrder));
                } catch {
                    // Ignore storage error
                }
                return newOrder;
            });
        }
    };

    if (variant === "insights") {
        if (isLoading) {
            return (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <InsightCardSkeleton />
                    <InsightCardSkeleton />
                    <InsightCardSkeleton />
                </div>
            );
        }

        const insights = statsData?.insights;
        return (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <InsightCard
                    title="Largest Holding"
                    holding={insights?.largestHolding}
                    value={
                        insights?.largestHolding
                            ? `${insights.largestHolding.allocationPercent.toFixed(1)}% of portfolio`
                            : "Your biggest position will show here."
                    }
                />
                <InsightCard
                    title="Best Performer"
                    holding={insights?.bestPerformer}
                    value={
                        insights?.bestPerformer
                            ? `${insights.bestPerformer.totalReturn >= 0 ? "+" : ""}${insights.bestPerformer.totalReturn.toFixed(2)}% total return`
                            : "Your strongest winner will show here."
                    }
                />
                <InsightCard
                    title="Watch Concentration"
                    holding={insights?.worstPerformer}
                    value={`Top holding dominance ${insights?.topHoldingDominance?.toFixed(1) ?? "0.0"}%`}
                />
            </div>
        );
    }

    if (isLoading) {
        return (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                <CardSkeleton />
                <CardSkeleton />
                <CardSkeleton />
                <CardSkeleton />
            </div>
        );
    }

    const profitLoss = statsData?.profitLoss ?? 0;
    const unrealizedStr = maskValue(formatMoney(statsData?.unrealizedProfit ?? 0, { signed: true }));
    const realizedStr = maskValue(formatMoney(statsData?.realizedProfit ?? 0, { signed: true }));

    const renderWidget = (id: string) => {
        switch (id) {
            case "totalValue":
                return (
                    <SortableDashboardWidget key="totalValue" id="totalValue">
                        <MetricCard
                            label="Total Value"
                            value={maskValue(formatMoney(statsData?.currentValue ?? 0))}
                            caption="Current portfolio worth"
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
                            caption={`Unrealized ${unrealizedStr} · Realized ${realizedStr}`}
                            accentClass={accentFor(profitLoss)}
                        />
                    </SortableDashboardWidget>
                );
            case "totalROI":
                return (
                    <SortableDashboardWidget key="totalROI" id="totalROI">
                        <MetricCard
                            label="Total ROI"
                            value={`${(statsData?.profitPercentage ?? 0) >= 0 ? "+" : ""}${(statsData?.profitPercentage ?? 0).toFixed(2)}%`}
                            caption="Return since inception"
                            accentClass={accentFor(statsData?.profitPercentage ?? 0)}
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
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
                    {statsOrder.map((id) => renderWidget(id))}
                </div>
            </SortableContext>
        </DndContext>
    );
};

export default PortfolioStats;
