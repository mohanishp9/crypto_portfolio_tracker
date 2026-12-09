import { useMemo, useState } from "react";
import { X, Scale, Calculator, Sparkles } from "lucide-react";
import type { HoldingStat, PortfolioStatsResponse } from "../types/portfolio.types";
import { useCurrency } from "../context/CurrencyContext";
import { usePrivacy } from "../context/PrivacyContext";

interface PortfolioToolsModalProps {
    isOpen: boolean;
    onClose: () => void;
    statsData?: PortfolioStatsResponse;
    activePortfolioId: string;
}

type ToolTab = "rebalancer" | "dca" | "whatif";

const PortfolioToolsModal = ({
    isOpen,
    onClose,
    statsData,
    activePortfolioId,
}: PortfolioToolsModalProps) => {
    const [activeTab, setActiveTab] = useState<ToolTab>("rebalancer");
    const { formatMoney } = useCurrency();
    const { maskValue } = usePrivacy();

    const holdings = useMemo(() => statsData?.portfolio ?? [], [statsData?.portfolio]);
    const totalValue = statsData?.currentValue ?? 0;
    const totalInvestment = statsData?.investment ?? 0;

    // ── Rebalancer State ───────────────────────────────────────
    const storageKey = `cyphersight_targets_${activePortfolioId}`;
    const [targets, setTargets] = useState<Record<string, string>>(() => {
        try {
            const saved = localStorage.getItem(storageKey);
            if (saved) return JSON.parse(saved);
        } catch {
            // Ignore parse errors
        }
        const initial: Record<string, string> = {};
        for (const h of holdings) {
            initial[h.coinId] = h.allocationPercent.toFixed(1);
        }
        return initial;
    });

    const updateTarget = (coinId: string, val: string) => {
        const next = { ...targets, [coinId]: val };
        setTargets(next);
        try {
            localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
            // Ignore storage errors
        }
    };

    const applyEqualWeights = () => {
        if (holdings.length === 0) return;
        const even = (100 / holdings.length).toFixed(1);
        const next: Record<string, string> = {};
        holdings.forEach((h, idx) => {
            if (idx === holdings.length - 1) {
                const used = Number(even) * (holdings.length - 1);
                next[h.coinId] = Math.max(0, 100 - used).toFixed(1);
            } else {
                next[h.coinId] = even;
            }
        });
        setTargets(next);
        try {
            localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
            // Ignore
        }
    };

    const targetSum = useMemo(
        () =>
            holdings.reduce((sum, h) => {
                const n = parseFloat(targets[h.coinId] ?? String(h.allocationPercent));
                return sum + (Number.isFinite(n) ? n : 0);
            }, 0),
        [holdings, targets]
    );

    // ── DCA Simulator State ────────────────────────────────────
    const [dcaCoinId, setDcaCoinId] = useState<string>(() => holdings[0]?.coinId ?? "");
    const selectedDcaHolding: HoldingStat | undefined = useMemo(
        () => holdings.find((h) => h.coinId === dcaCoinId) ?? holdings[0],
        [holdings, dcaCoinId]
    );
    const [dcaAmountUsd, setDcaAmountUsd] = useState<string>("500");
    const [dcaBuyPriceUsd, setDcaBuyPriceUsd] = useState<string>(() =>
        holdings[0]?.currentPrice ? String(holdings[0].currentPrice) : ""
    );

    const handleDcaCoinChange = (nextId: string) => {
        setDcaCoinId(nextId);
        const found = holdings.find((h) => h.coinId === nextId);
        if (found) {
            setDcaBuyPriceUsd(String(found.currentPrice));
        }
    };

    const dcaResult = useMemo(() => {
        if (!selectedDcaHolding) return null;
        const invest = parseFloat(dcaAmountUsd) || 0;
        const buyPrice = parseFloat(dcaBuyPriceUsd) || selectedDcaHolding.currentPrice || 0;
        if (invest <= 0 || buyPrice <= 0) return null;

        const addedQty = invest / buyPrice;
        const newQty = selectedDcaHolding.quantity + addedQty;
        const newTotalCost = selectedDcaHolding.totalCost + invest;
        const newAvgPrice = newQty > 0 ? newTotalCost / newQty : 0;
        const avgChangePct =
            selectedDcaHolding.avgBuyPrice > 0
                ? ((newAvgPrice - selectedDcaHolding.avgBuyPrice) / selectedDcaHolding.avgBuyPrice) * 100
                : 0;
        const newMarketValue = newQty * selectedDcaHolding.currentPrice;
        const newWeight = totalValue + invest > 0 ? (newMarketValue / (totalValue + invest)) * 100 : 0;

        return {
            addedQty,
            newQty,
            newTotalCost,
            newAvgPrice,
            avgChangePct,
            newWeight,
        };
    }, [selectedDcaHolding, dcaAmountUsd, dcaBuyPriceUsd, totalValue]);

    // ── What-If Projector State ────────────────────────────────
    const [whatIfPrices, setWhatIfPrices] = useState<Record<string, string>>({});

    const applyMultiplier = (mult: number) => {
        const next: Record<string, string> = {};
        for (const h of holdings) {
            next[h.coinId] = (h.currentPrice * mult).toFixed(h.currentPrice * mult >= 1 ? 2 : 6);
        }
        setWhatIfPrices(next);
    };

    const projectedTotals = useMemo(() => {
        let projectedValue = 0;
        for (const h of holdings) {
            const p = parseFloat(whatIfPrices[h.coinId] ?? "");
            const effectivePrice = Number.isFinite(p) && p >= 0 ? p : h.currentPrice;
            projectedValue += h.quantity * effectivePrice;
        }
        const projectedPnl = projectedValue - totalInvestment;
        const projectedRoi = totalInvestment > 0 ? (projectedPnl / totalInvestment) * 100 : 0;
        const deltaValue = projectedValue - totalValue;
        return { projectedValue, projectedPnl, projectedRoi, deltaValue };
    }, [holdings, whatIfPrices, totalInvestment, totalValue]);

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-[110] flex items-center justify-center px-4 bg-surface-primary/80"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="w-full max-w-3xl max-h-[88vh] bg-surface-secondary border border-border-primary rounded-sm shadow-2xl flex flex-col overflow-hidden">
                {/* Header */}
                <div className="px-6 py-4 border-b border-border-primary flex items-center justify-between bg-surface-primary/60 shrink-0">
                    <div>
                        <p className="text-xs font-medium text-accent">Zero-Quota Planning Suite</p>
                        <h2 className="font-semibold text-xl text-text-primary tracking-tight mt-0.5">
                            Portfolio Simulators &amp; Rebalancer
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary rounded-sm transition-colors"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Tabs */}
                <div className="px-6 pt-3 border-b border-border-primary flex gap-2 bg-surface-secondary shrink-0">
                    <button
                        type="button"
                        onClick={() => setActiveTab("rebalancer")}
                        className={`pb-2.5 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors ${
                            activeTab === "rebalancer"
                                ? "border-accent text-accent"
                                : "border-transparent text-text-tertiary hover:text-text-primary"
                        }`}
                    >
                        <Scale size={14} /> Rebalancer
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab("dca")}
                        className={`pb-2.5 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors ${
                            activeTab === "dca"
                                ? "border-accent text-accent"
                                : "border-transparent text-text-tertiary hover:text-text-primary"
                        }`}
                    >
                        <Calculator size={14} /> DCA Calculator
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab("whatif")}
                        className={`pb-2.5 px-3 text-xs font-semibold flex items-center gap-1.5 border-b-2 transition-colors ${
                            activeTab === "whatif"
                                ? "border-accent text-accent"
                                : "border-transparent text-text-tertiary hover:text-text-primary"
                        }`}
                    >
                        <Sparkles size={14} /> What-If Simulator
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
                    {holdings.length === 0 ? (
                        <div className="py-12 text-center text-sm text-text-tertiary">
                            Add at least one holding to use the Rebalancer, DCA Calculator, and What-If Simulator.
                        </div>
                    ) : (
                        <>
                            {/* 1. REBALANCER */}
                            {activeTab === "rebalancer" && (
                                <div className="space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <p className="text-xs text-text-secondary">
                                            Set your target allocation % for each coin to see exact Buy/Sell orders.
                                        </p>
                                        <div className="flex items-center gap-2">
                                            <span
                                                className={`text-xs font-mono px-2 py-1 rounded-sm border ${
                                                    Math.abs(targetSum - 100) < 0.2
                                                        ? "bg-positive-subtle text-positive border-positive/30"
                                                        : "bg-negative-subtle text-negative border-negative/30"
                                                }`}
                                            >
                                                Sum: {targetSum.toFixed(1)}%
                                            </span>
                                            <button
                                                type="button"
                                                onClick={applyEqualWeights}
                                                className="px-2.5 py-1 text-xs bg-surface-primary border border-border-primary hover:border-accent text-text-secondary hover:text-text-primary rounded-sm transition-colors"
                                            >
                                                Equal Weight
                                            </button>
                                        </div>
                                    </div>

                                    <div className="overflow-x-auto border border-border-primary rounded-sm">
                                        <table className="min-w-full text-xs">
                                            <thead className="bg-surface-primary/60 border-b border-border-primary text-text-tertiary">
                                                <tr>
                                                    <th className="px-4 py-2.5 text-left font-medium">Asset</th>
                                                    <th className="px-4 py-2.5 text-right font-medium">Current %</th>
                                                    <th className="px-4 py-2.5 text-right font-medium">Target %</th>
                                                    <th className="px-4 py-2.5 text-right font-medium">Action</th>
                                                    <th className="px-4 py-2.5 text-right font-medium">Units</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-border-primary/50">
                                                {holdings.map((h) => {
                                                    const rawTarget = targets[h.coinId] ?? h.allocationPercent.toFixed(1);
                                                    const targetPct = parseFloat(rawTarget) || 0;
                                                    const targetVal = (totalValue * targetPct) / 100;
                                                    const deltaUsd = targetVal - h.value;
                                                    const absDelta = Math.abs(deltaUsd);
                                                    const action = absDelta < 1 ? "HOLD" : deltaUsd > 0 ? "BUY" : "SELL";
                                                    const units = h.currentPrice > 0 ? absDelta / h.currentPrice : 0;

                                                    return (
                                                        <tr key={h.coinId} className="hover:bg-surface-tertiary/40">
                                                            <td className="px-4 py-3 font-medium text-text-primary">
                                                                {h.coinName}{" "}
                                                                <span className="font-mono text-text-tertiary uppercase">
                                                                    {h.coinSymbol}
                                                                </span>
                                                            </td>
                                                            <td className="px-4 py-3 text-right font-mono text-text-secondary">
                                                                {h.allocationPercent.toFixed(1)}%
                                                            </td>
                                                            <td className="px-4 py-3 text-right">
                                                                <input
                                                                    type="number"
                                                                    min="0"
                                                                    max="100"
                                                                    step="0.5"
                                                                    value={rawTarget}
                                                                    onChange={(e) => updateTarget(h.coinId, e.target.value)}
                                                                    className="w-20 text-right px-2 py-1 bg-surface-primary border border-border-primary rounded-sm font-mono text-text-primary focus:outline-none focus:border-accent"
                                                                />
                                                            </td>
                                                            <td className="px-4 py-3 text-right font-mono">
                                                                {action === "HOLD" ? (
                                                                    <span className="text-text-tertiary">On target</span>
                                                                ) : (
                                                                    <span className={action === "BUY" ? "text-positive font-semibold" : "text-negative font-semibold"}>
                                                                        {action} {maskValue(formatMoney(absDelta))}
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-3 text-right font-mono text-text-secondary">
                                                                {action === "HOLD"
                                                                    ? "—"
                                                                    : maskValue(`${units.toLocaleString(undefined, { maximumFractionDigits: 4 })} ${h.coinSymbol.toUpperCase()}`)}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}

                            {/* 2. DCA SIMULATOR */}
                            {activeTab === "dca" && selectedDcaHolding && (
                                <div className="space-y-5">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                        <div>
                                            <label className="block text-xs font-medium text-text-tertiary mb-1.5">
                                                Asset
                                            </label>
                                            <select
                                                value={selectedDcaHolding.coinId}
                                                onChange={(e) => handleDcaCoinChange(e.target.value)}
                                                className="w-full px-3 py-2 bg-surface-primary border border-border-primary rounded-sm text-sm text-text-primary focus:outline-none focus:border-accent"
                                            >
                                                {holdings.map((h) => (
                                                    <option key={h.coinId} value={h.coinId}>
                                                        {h.coinName} ({h.coinSymbol.toUpperCase()})
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-text-tertiary mb-1.5">
                                                Planned Buy (USD)
                                            </label>
                                            <input
                                                type="number"
                                                min="0"
                                                step="any"
                                                value={dcaAmountUsd}
                                                onChange={(e) => setDcaAmountUsd(e.target.value)}
                                                className="w-full px-3 py-2 bg-surface-primary border border-border-primary rounded-sm font-mono text-sm text-text-primary focus:outline-none focus:border-accent"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-text-tertiary mb-1.5">
                                                Buy Price (USD)
                                            </label>
                                            <input
                                                type="number"
                                                min="0"
                                                step="any"
                                                value={dcaBuyPriceUsd}
                                                onChange={(e) => setDcaBuyPriceUsd(e.target.value)}
                                                className="w-full px-3 py-2 bg-surface-primary border border-border-primary rounded-sm font-mono text-sm text-text-primary focus:outline-none focus:border-accent"
                                            />
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        {[
                                            { label: "Current Price", mult: 1 },
                                            { label: "-10% Dip", mult: 0.9 },
                                            { label: "-25% Dip", mult: 0.75 },
                                            { label: "-50% Crash", mult: 0.5 },
                                        ].map((preset) => (
                                            <button
                                                key={preset.label}
                                                type="button"
                                                onClick={() =>
                                                    setDcaBuyPriceUsd(
                                                        (selectedDcaHolding.currentPrice * preset.mult).toFixed(
                                                            selectedDcaHolding.currentPrice >= 1 ? 2 : 6
                                                        )
                                                    )
                                                }
                                                className="px-2.5 py-1 bg-surface-primary border border-border-primary hover:border-accent rounded-sm text-xs text-text-secondary hover:text-text-primary transition-colors"
                                            >
                                                {preset.label}
                                            </button>
                                        ))}
                                    </div>

                                    {dcaResult && (
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                                            <SummaryBox
                                                label="Current Avg Price"
                                                value={maskValue(formatMoney(selectedDcaHolding.avgBuyPrice))}
                                            />
                                            <SummaryBox
                                                label="New Avg Price"
                                                value={maskValue(formatMoney(dcaResult.newAvgPrice))}
                                                sub={`${dcaResult.avgChangePct >= 0 ? "+" : ""}${dcaResult.avgChangePct.toFixed(2)}% vs old`}
                                                tone={dcaResult.avgChangePct <= 0 ? "positive" : "negative"}
                                            />
                                            <SummaryBox
                                                label="New Holdings"
                                                value={maskValue(
                                                    `${dcaResult.newQty.toLocaleString(undefined, { maximumFractionDigits: 4 })} ${selectedDcaHolding.coinSymbol.toUpperCase()}`
                                                )}
                                                sub={`+${maskValue(dcaResult.addedQty.toFixed(4))} added`}
                                            />
                                            <SummaryBox
                                                label="New Weight"
                                                value={`${dcaResult.newWeight.toFixed(1)}%`}
                                                sub={`from ${selectedDcaHolding.allocationPercent.toFixed(1)}%`}
                                            />
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* 3. WHAT-IF SIMULATOR */}
                            {activeTab === "whatif" && (
                                <div className="space-y-4">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <p className="text-xs text-text-secondary">
                                            Simulate future coin prices or apply a market multiplier.
                                        </p>
                                        <div className="flex flex-wrap gap-1.5">
                                            {[0.5, 1, 1.5, 2, 3, 5].map((mult) => (
                                                <button
                                                    key={mult}
                                                    type="button"
                                                    onClick={() => applyMultiplier(mult)}
                                                    className="px-2.5 py-1 bg-surface-primary border border-border-primary hover:border-accent rounded-sm text-xs font-mono text-text-secondary hover:text-text-primary transition-colors"
                                                >
                                                    {mult === 1 ? "Reset" : `${mult}x`}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <SummaryBox
                                            label="Projected Value"
                                            value={maskValue(formatMoney(projectedTotals.projectedValue))}
                                            sub={`${projectedTotals.deltaValue >= 0 ? "+" : ""}${maskValue(formatMoney(projectedTotals.deltaValue))} vs now`}
                                            tone={projectedTotals.deltaValue >= 0 ? "positive" : "negative"}
                                        />
                                        <SummaryBox
                                            label="Projected Net PnL"
                                            value={maskValue(formatMoney(projectedTotals.projectedPnl, { signed: true }))}
                                            tone={projectedTotals.projectedPnl >= 0 ? "positive" : "negative"}
                                        />
                                        <SummaryBox
                                            label="Projected ROI"
                                            value={`${projectedTotals.projectedRoi >= 0 ? "+" : ""}${projectedTotals.projectedRoi.toFixed(2)}%`}
                                            tone={projectedTotals.projectedRoi >= 0 ? "positive" : "negative"}
                                        />
                                    </div>

                                    <div className="overflow-x-auto border border-border-primary rounded-sm">
                                        <table className="min-w-full text-xs">
                                            <thead className="bg-surface-primary/60 border-b border-border-primary text-text-tertiary">
                                                <tr>
                                                    <th className="px-4 py-2.5 text-left font-medium">Asset</th>
                                                    <th className="px-4 py-2.5 text-right font-medium">Current (USD)</th>
                                                    <th className="px-4 py-2.5 text-right font-medium">Simulated (USD)</th>
                                                    <th className="px-4 py-2.5 text-right font-medium">Projected Value</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-border-primary/50">
                                                {holdings.map((h) => {
                                                    const rawSim = whatIfPrices[h.coinId] ?? String(h.currentPrice);
                                                    const simNum = parseFloat(rawSim);
                                                    const effective = Number.isFinite(simNum) && simNum >= 0 ? simNum : h.currentPrice;
                                                    return (
                                                        <tr key={h.coinId} className="hover:bg-surface-tertiary/40">
                                                            <td className="px-4 py-2.5 font-medium text-text-primary">
                                                                {h.coinName}
                                                            </td>
                                                            <td className="px-4 py-2.5 text-right font-mono text-text-tertiary">
                                                                ${h.currentPrice.toLocaleString(undefined, { maximumFractionDigits: 6 })}
                                                            </td>
                                                            <td className="px-4 py-2.5 text-right">
                                                                <input
                                                                    type="number"
                                                                    min="0"
                                                                    step="any"
                                                                    value={rawSim}
                                                                    onChange={(e) =>
                                                                        setWhatIfPrices((prev) => ({
                                                                            ...prev,
                                                                            [h.coinId]: e.target.value,
                                                                        }))
                                                                    }
                                                                    className="w-28 text-right px-2 py-1 bg-surface-primary border border-border-primary rounded-sm font-mono text-text-primary focus:outline-none focus:border-accent"
                                                                />
                                                            </td>
                                                            <td className="px-4 py-2.5 text-right font-mono font-medium text-text-primary">
                                                                {maskValue(formatMoney(h.quantity * effective))}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

const SummaryBox = ({
    label,
    value,
    sub,
    tone,
}: {
    label: string;
    value: string;
    sub?: string;
    tone?: "positive" | "negative";
}) => (
    <div className="p-3.5 bg-surface-primary border border-border-primary rounded-sm">
        <div className="text-[11px] text-text-tertiary">{label}</div>
        <div
            className={`font-mono text-base font-semibold mt-1 ${
                tone === "positive" ? "text-positive" : tone === "negative" ? "text-negative" : "text-text-primary"
            }`}
        >
            {value}
        </div>
        {sub && <div className="text-[11px] font-mono text-text-tertiary mt-0.5">{sub}</div>}
    </div>
);

export default PortfolioToolsModal;
