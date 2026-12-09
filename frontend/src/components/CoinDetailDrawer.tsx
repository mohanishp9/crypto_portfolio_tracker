import { useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import toast from "react-hot-toast";
import type { RootState } from "../app/store";
import {
    useAddAlertMutation,
    useGetCoinChartQuery,
    useGetCoinDetailQuery,
    useGetPortfolioStatsQuery,
} from "../services/portfolioApi";
import { openAddModalWithCoin } from "../features/portfolio/portfolioSlice";
import { X, ExternalLink, Plus, Bell, TrendingUp, TrendingDown } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { CURRENCY_META, useCurrency } from "../context/CurrencyContext";
import { usePrivacy } from "../context/PrivacyContext";
import type { FiatCurrency } from "../types/portfolio.types";

const CHART_TIMEFRAMES = [
    { label: "24H", days: 1 },
    { label: "7D", days: 7 },
    { label: "30D", days: 30 },
    { label: "90D", days: 90 },
    { label: "1Y", days: 365 },
] as const;

const CoinDetailDrawer = ({
    coinId,
    onClose,
}: {
    coinId: string | null;
    onClose: () => void;
}) => {
    const dispatch = useDispatch();
    const activePortfolioId = useSelector((state: RootState) => state.portfolio.activePortfolioId);
    const [days, setDays] = useState<number>(7);
    const [showAlertForm, setShowAlertForm] = useState(false);
    const [alertDirection, setAlertDirection] = useState<"ABOVE" | "BELOW">("ABOVE");
    const [alertTargetInput, setAlertTargetInput] = useState<{ currency: FiatCurrency; value: string } | null>(null);

    const { data, isLoading } = useGetCoinDetailQuery(coinId ?? "", { skip: !coinId });
    const { data: chartData, isLoading: chartLoading, isFetching: chartFetching } = useGetCoinChartQuery(
        { coinId: coinId ?? "", days },
        { skip: !coinId }
    );
    const { data: statsData } = useGetPortfolioStatsQuery(activePortfolioId, { skip: !coinId });
    const [addAlert, { isLoading: isCreatingAlert }] = useAddAlertMutation();

    const { activeFiatCurrency, formatMoney, fromUsd, toUsd } = useCurrency();
    const { maskValue } = usePrivacy();

    const position = useMemo(
        () => statsData?.portfolio.find((h) => h.coinId === coinId) ?? null,
        [statsData, coinId]
    );

    if (!coinId) return null;

    const coin = data?.coin;

    const formatAxisDate = (ts: number) =>
        days === 1
            ? new Date(ts).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
            : new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });

    const formatTooltipDate = (ts: number) =>
        new Date(ts).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

    const handleQuickTrade = () => {
        if (!coin) return;
        onClose();
        dispatch(
            openAddModalWithCoin({
                coinId: coin.id,
                coinName: coin.name,
                coinSymbol: coin.symbol,
                price: coin.currentPrice,
            })
        );
    };

    const displayedAlertTarget =
        alertTargetInput && alertTargetInput.currency === activeFiatCurrency
            ? alertTargetInput.value
            : coin
              ? fromUsd(coin.currentPrice).toFixed(fromUsd(coin.currentPrice) >= 1 ? 2 : 6)
              : "";

    const handleOpenAlertForm = () => {
        if (coin && !showAlertForm) {
            const localCurrent = fromUsd(coin.currentPrice);
            setAlertTargetInput({
                currency: activeFiatCurrency,
                value: localCurrent.toFixed(localCurrent >= 1 ? 2 : 6),
            });
        }
        setShowAlertForm((prev) => !prev);
    };

    const handleCreateAlert = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!coin) return;
        const targetPriceLocal = parseFloat(displayedAlertTarget);
        if (Number.isNaN(targetPriceLocal) || targetPriceLocal <= 0) {
            toast.error("Enter a valid target price.");
            return;
        }
        const targetPrice = toUsd(targetPriceLocal);
        if (alertDirection === "ABOVE" && targetPrice <= coin.currentPrice) {
            toast.error("Target price must be above current price.");
            return;
        }
        if (alertDirection === "BELOW" && targetPrice >= coin.currentPrice) {
            toast.error("Target price must be below current price.");
            return;
        }

        try {
            await addAlert({
                coinId: coin.id,
                coinName: coin.name,
                coinSymbol: coin.symbol,
                direction: alertDirection,
                targetPrice,
            }).unwrap();
            toast.success(`Price alert set for ${coin.symbol.toUpperCase()}`);
            setShowAlertForm(false);
        } catch (err: unknown) {
            const error = err as { data?: { message?: string } };
            toast.error(error?.data?.message || "Failed to create alert.");
        }
    };

    return (
        <div
            className="fixed inset-0 z-[100] flex justify-end bg-surface-primary/80"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="w-full max-w-md h-full overflow-y-auto custom-scrollbar bg-surface-primary border-l border-border-primary shadow-2xl flex flex-col animate-slide-in">
                <div className="p-6 bg-surface-secondary border-b border-border-primary flex justify-between items-start shrink-0">
                    <div>
                        <p className="text-xs font-medium text-text-tertiary">
                            Coin detail
                        </p>
                        <h3 className="font-semibold text-2xl text-text-primary tracking-tight mt-1">
                            {coin?.name ?? coinId}
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary rounded-sm transition-colors"
                    >
                        <X size={20} />
                    </button>
                </div>

                {isLoading && (
                    <div className="p-8 text-sm text-text-tertiary animate-pulse">
                        Loading coin details...
                    </div>
                )}

                {coin && (
                    <div className="p-6 space-y-5">
                        {/* Price & Quick Actions */}
                        <div className="p-5 bg-surface-secondary rounded-sm border border-border-primary space-y-4">
                            <div className="flex items-center gap-4">
                                {coin.image && (
                                    <img src={coin.image} alt={coin.name} className="w-11 h-11 rounded-full shrink-0" />
                                )}
                                <div className="min-w-0 flex-1">
                                    <div className="text-2xl font-semibold text-text-primary font-mono tracking-tight">
                                        {formatMoney(coin.currentPrice)}
                                    </div>
                                    <div className="flex items-center gap-3 mt-1 text-xs font-mono">
                                        <span className={coin.priceChange24h >= 0 ? "text-positive" : "text-negative"}>
                                            {coin.priceChange24h >= 0 ? "+" : ""}
                                            {coin.priceChange24h.toFixed(2)}% 24H
                                        </span>
                                        {typeof coin.priceChange7d === "number" && (
                                            <span className={coin.priceChange7d >= 0 ? "text-positive" : "text-negative"}>
                                                {coin.priceChange7d >= 0 ? "+" : ""}
                                                {coin.priceChange7d.toFixed(2)}% 7D
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="flex gap-2 pt-2 border-t border-border-primary">
                                <button
                                    type="button"
                                    onClick={handleQuickTrade}
                                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-accent-subtle border border-accent/30 text-accent hover:bg-accent/20 rounded-sm text-xs font-semibold transition-colors"
                                >
                                    <Plus size={14} /> Log Trade
                                </button>
                                <button
                                    type="button"
                                    onClick={handleOpenAlertForm}
                                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 border rounded-sm text-xs font-semibold transition-colors ${
                                        showAlertForm
                                            ? "bg-surface-tertiary border-accent/40 text-accent"
                                            : "bg-surface-primary border-border-primary text-text-secondary hover:text-text-primary hover:bg-surface-tertiary"
                                    }`}
                                >
                                    <Bell size={14} /> Set Alert
                                </button>
                            </div>

                            {showAlertForm && (
                                <form onSubmit={handleCreateAlert} className="pt-3 border-t border-border-primary space-y-2.5">
                                    <div className="flex gap-2">
                                        {(["ABOVE", "BELOW"] as const).map((dir) => (
                                            <button
                                                key={dir}
                                                type="button"
                                                onClick={() => setAlertDirection(dir)}
                                                className={`flex-1 py-1.5 text-xs font-medium rounded-sm border flex items-center justify-center gap-1 transition-colors ${
                                                    alertDirection === dir
                                                        ? "bg-accent/10 border-accent/30 text-accent"
                                                        : "bg-surface-primary border-border-primary text-text-tertiary hover:text-text-primary"
                                                }`}
                                            >
                                                {dir === "ABOVE" ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                                                {dir}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="flex gap-2">
                                        <div className="relative flex-1">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-text-tertiary pointer-events-none">
                                                {CURRENCY_META[activeFiatCurrency].symbol}
                                            </span>
                                            <input
                                                type="text"
                                                inputMode="decimal"
                                                value={displayedAlertTarget}
                                                onChange={(e) => {
                                                    const v = e.target.value;
                                                    if (v === "" || /^\d*\.?\d*$/.test(v)) {
                                                        setAlertTargetInput({
                                                            currency: activeFiatCurrency,
                                                            value: v,
                                                        });
                                                    }
                                                }}
                                                placeholder={`Target ${activeFiatCurrency} price`}
                                                className="w-full bg-surface-primary border border-border-primary text-text-primary font-mono text-xs pl-7 pr-3 py-2 rounded-sm focus:outline-none focus:border-accent"
                                            />
                                        </div>
                                        <button
                                            type="submit"
                                            disabled={isCreatingAlert}
                                            className="px-3 py-2 bg-accent text-white rounded-sm text-xs font-semibold disabled:opacity-50"
                                        >
                                            {isCreatingAlert ? "Saving..." : "Save"}
                                        </button>
                                    </div>
                                </form>
                            )}
                        </div>

                        {/* User Position Card (if held) */}
                        {position && (
                            <div className="p-4 bg-surface-secondary border border-accent/25 rounded-sm">
                                <div className="flex items-center justify-between mb-3">
                                    <span className="text-xs font-semibold text-accent">Your Position</span>
                                    <span className="text-xs font-mono text-text-tertiary">
                                        {position.allocationPercent.toFixed(1)}% of portfolio
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 gap-3 text-xs">
                                    <div>
                                        <span className="text-text-tertiary block">Holdings</span>
                                        <span className="font-mono text-sm font-medium text-text-primary mt-0.5 block">
                                            {maskValue(`${position.quantity.toLocaleString(undefined, { maximumFractionDigits: 6 })} ${position.coinSymbol.toUpperCase()}`)}
                                        </span>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-text-tertiary block">Market Value</span>
                                        <span className="font-mono text-sm font-medium text-text-primary mt-0.5 block">
                                            {maskValue(formatMoney(position.value))}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="text-text-tertiary block">Avg Cost</span>
                                        <span className="font-mono text-sm text-text-secondary mt-0.5 block">
                                            {maskValue(formatMoney(position.avgBuyPrice))}
                                        </span>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-text-tertiary block">Unrealized PnL</span>
                                        <span className={`font-mono text-sm font-medium mt-0.5 block ${position.unrealizedProfit >= 0 ? "text-positive" : "text-negative"}`}>
                                            {maskValue(formatMoney(position.unrealizedProfit, { signed: true }))} ({position.totalReturn >= 0 ? "+" : ""}{position.totalReturn.toFixed(1)}%)
                                        </span>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Key Metrics Grid */}
                        <div className="grid grid-cols-2 gap-3">
                            <InfoBlock label="Market rank" value={coin.marketCapRank ? `#${coin.marketCapRank}` : "N/A"} />
                            <InfoBlock label="Market cap" value={coin.marketCap ? formatMoney(coin.marketCap, { compact: true }) : "N/A"} />
                            <InfoBlock label="24H high" value={coin.high24h ? formatMoney(coin.high24h) : "N/A"} />
                            <InfoBlock label="24H low" value={coin.low24h ? formatMoney(coin.low24h) : "N/A"} />
                            <InfoBlock label="24H volume" value={coin.totalVolume ? formatMoney(coin.totalVolume, { compact: true }) : "N/A"} />
                            <InfoBlock
                                label="All-Time High"
                                value={
                                    coin.ath
                                        ? `${formatMoney(coin.ath)}${typeof coin.athChangePercentage === "number" ? ` (${coin.athChangePercentage.toFixed(1)}%)` : ""}`
                                        : "N/A"
                                }
                            />
                        </div>

                        {/* Interactive Multi-Timeframe Chart Section */}
                        <div className="p-4 bg-surface-secondary border border-border-primary rounded-sm">
                            <div className="flex items-center justify-between gap-2 mb-4">
                                <span className="text-xs text-text-tertiary font-medium">Price History</span>
                                <div className="flex items-center gap-1 bg-surface-primary border border-border-primary rounded-sm p-0.5">
                                    {CHART_TIMEFRAMES.map((tf) => (
                                        <button
                                            key={tf.days}
                                            type="button"
                                            onClick={() => setDays(tf.days)}
                                            className={`px-2 py-1 text-[11px] font-mono rounded-sm transition-colors ${
                                                days === tf.days
                                                    ? "bg-accent text-white font-semibold"
                                                    : "text-text-tertiary hover:text-text-primary"
                                            }`}
                                        >
                                            {tf.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="h-48 overflow-x-auto custom-scrollbar">
                                {chartLoading || chartFetching ? (
                                    <div className="h-full flex items-center justify-center text-sm text-text-tertiary animate-pulse">
                                        Loading chart...
                                    </div>
                                ) : chartData?.prices?.length ? (
                                    <div className="min-w-[360px] h-full">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <AreaChart data={chartData.prices} margin={{ top: 5, right: 0, left: -12, bottom: 0 }}>
                                                <defs>
                                                    <linearGradient id="drawerColorPrice" x1="0" y1="0" x2="0" y2="1">
                                                        <stop offset="5%" stopColor="#2962ff" stopOpacity={0.28} />
                                                        <stop offset="95%" stopColor="#2962ff" stopOpacity={0} />
                                                    </linearGradient>
                                                </defs>
                                                <XAxis
                                                    dataKey="timestamp"
                                                    tickFormatter={formatAxisDate}
                                                    tick={{ fill: "var(--color-text-tertiary)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                                                    axisLine={false}
                                                    tickLine={false}
                                                    minTickGap={30}
                                                />
                                                <YAxis
                                                    tickFormatter={(val) => formatMoney(Number(val), { compact: true, maximumFractionDigits: 2 })}
                                                    tick={{ fill: "var(--color-text-tertiary)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                                                    axisLine={false}
                                                    tickLine={false}
                                                    domain={["auto", "auto"]}
                                                />
                                                <Tooltip
                                                    contentStyle={{
                                                        background: "var(--color-surface-primary)",
                                                        border: "1px solid var(--color-border-primary)",
                                                        borderRadius: "4px",
                                                        fontFamily: "var(--font-mono)",
                                                        fontSize: "0.7rem",
                                                    }}
                                                    labelFormatter={(l) => formatTooltipDate(l as number)}
                                                    itemStyle={{ color: "var(--color-text-primary)" }}
                                                    formatter={(val: number) => [formatMoney(val), "Price"]}
                                                />
                                                <Area
                                                    type="monotone"
                                                    dataKey="price"
                                                    stroke="#2962ff"
                                                    fillOpacity={1}
                                                    fill="url(#drawerColorPrice)"
                                                    strokeWidth={2}
                                                    isAnimationActive={false}
                                                />
                                            </AreaChart>
                                        </ResponsiveContainer>
                                    </div>
                                ) : (
                                    <div className="h-full flex items-center justify-center text-sm text-text-tertiary">
                                        No chart data available
                                    </div>
                                )}
                            </div>
                        </div>

                        {coin.description && (
                            <div className="pt-4 border-t border-border-primary/50">
                                <p className="text-text-tertiary text-sm leading-relaxed text-justify">
                                    {coin.description}
                                </p>
                            </div>
                        )}

                        {coin.homepage && (
                            <a
                                href={coin.homepage}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-2 text-accent hover:text-accent text-sm font-medium transition-colors"
                            >
                                <ExternalLink size={16} /> Visit Homepage
                            </a>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

const InfoBlock = ({ label, value }: { label: string; value: string }) => (
    <div className="p-4 bg-surface-secondary border border-border-primary rounded-sm">
        <div className="text-xs text-text-tertiary">{label}</div>
        <div className="text-sm font-semibold text-text-primary mt-1 font-mono truncate" title={value}>
            {value}
        </div>
    </div>
);

export default CoinDetailDrawer;
