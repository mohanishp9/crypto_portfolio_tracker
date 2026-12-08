import { useState } from "react";
import { Gauge, TrendingUp, TrendingDown } from "lucide-react";
import { useGetMarketOverviewQuery } from "../services/portfolioApi";
import { useCurrency } from "../context/CurrencyContext";
import { Skeleton } from "./common/Skeleton";

interface MarketSentimentCardProps {
    onSelectCoin: (coinId: string) => void;
}

const getSentimentTone = (value: number) => {
    if (value >= 75) return { bar: "bg-positive", text: "text-positive" };
    if (value >= 55) return { bar: "bg-positive", text: "text-positive" };
    if (value >= 45) return { bar: "bg-accent", text: "text-accent" };
    if (value >= 25) return { bar: "bg-negative", text: "text-negative" };
    return { bar: "bg-negative", text: "text-negative" };
};

const MarketSentimentCard = ({ onSelectCoin }: MarketSentimentCardProps) => {
    const { data, isLoading } = useGetMarketOverviewQuery(undefined, {
        pollingInterval: 300_000,
    });
    const { formatMoney } = useCurrency();
    const [moverTab, setMoverTab] = useState<"gainers" | "losers">("gainers");

    if (isLoading) {
        return (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-8">
                <div className="p-6 bg-surface-secondary border border-border-primary rounded-sm space-y-4">
                    <Skeleton className="w-36 h-4" />
                    <Skeleton className="w-24 h-8" />
                    <Skeleton className="w-full h-3" />
                </div>
                <div className="p-6 bg-surface-secondary border border-border-primary rounded-sm space-y-4">
                    <Skeleton className="w-40 h-4" />
                    <Skeleton className="w-full h-6" />
                    <Skeleton className="w-full h-6" />
                    <Skeleton className="w-full h-6" />
                </div>
            </div>
        );
    }

    const currentFng = data?.fearGreed.current;
    const fngHistory = data?.fearGreed.history ?? [];
    const tone = getSentimentTone(currentFng?.value ?? 50);
    const moversList = moverTab === "gainers" ? (data?.movers.gainers ?? []) : (data?.movers.losers ?? []);

    return (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-8">
            {/* Crypto Fear & Greed Index */}
            <div className="p-6 bg-surface-secondary border border-border-primary rounded-sm flex flex-col justify-between">
                <div>
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-text-tertiary flex items-center gap-1.5">
                            <Gauge size={13} className="text-accent" /> Market Sentiment
                        </p>
                        <span className="text-[11px] font-mono text-text-tertiary">Fear &amp; Greed Index</span>
                    </div>

                    {currentFng ? (
                        <div className="mt-4">
                            <div className="flex items-baseline gap-3">
                                <span className={`font-mono text-4xl font-semibold tracking-tight ${tone.text}`}>
                                    {currentFng.value}
                                </span>
                                <span className="text-sm font-semibold text-text-primary">
                                    {currentFng.classification}
                                </span>
                                <span className="text-xs font-mono text-text-tertiary ml-auto">/ 100</span>
                            </div>

                            <div className="w-full h-2 bg-surface-primary border border-border-primary rounded-sm overflow-hidden mt-4">
                                <div
                                    className={`h-full transition-all duration-500 ${tone.bar}`}
                                    style={{ width: `${Math.min(100, Math.max(0, currentFng.value))}%` }}
                                />
                            </div>
                            <div className="flex justify-between text-[11px] font-mono text-text-tertiary mt-2">
                                <span>0 Extreme Fear</span>
                                <span>50 Neutral</span>
                                <span>100 Extreme Greed</span>
                            </div>
                        </div>
                    ) : (
                        <p className="text-sm text-text-tertiary mt-4">
                            Sentiment index temporarily unavailable.
                        </p>
                    )}
                </div>

                {fngHistory.length > 1 && (
                    <div className="mt-5 pt-4 border-t border-border-primary flex items-center justify-between gap-2 overflow-x-auto">
                        <span className="text-[11px] text-text-tertiary shrink-0">7D trend</span>
                        <div className="flex items-center gap-2">
                            {fngHistory.slice(0, 7).reverse().map((entry, idx) => (
                                <div
                                    key={entry.timestamp || idx}
                                    title={`${new Date(entry.timestamp).toLocaleDateString()}: ${entry.value} (${entry.classification})`}
                                    className="px-2 py-1 bg-surface-primary border border-border-primary rounded-sm text-[11px] font-mono text-text-secondary"
                                >
                                    {entry.value}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* Market Top 100 Movers */}
            <div className="p-6 bg-surface-secondary border border-border-primary rounded-sm">
                <div className="flex items-center justify-between gap-3 mb-4">
                    <div>
                        <p className="text-xs font-medium text-text-tertiary">Market Movers (Top 100)</p>
                        <h3 className="font-semibold text-base text-text-primary tracking-tight mt-1">
                            24H Market Leaders
                        </h3>
                    </div>

                    <div className="flex items-center bg-surface-primary border border-border-primary rounded-sm p-0.5">
                        <button
                            type="button"
                            onClick={() => setMoverTab("gainers")}
                            className={`px-2.5 py-1 text-xs font-medium rounded-sm flex items-center gap-1 transition-colors ${
                                moverTab === "gainers"
                                    ? "bg-positive-subtle text-positive font-semibold"
                                    : "text-text-tertiary hover:text-text-primary"
                            }`}
                        >
                            <TrendingUp size={12} /> Gainers
                        </button>
                        <button
                            type="button"
                            onClick={() => setMoverTab("losers")}
                            className={`px-2.5 py-1 text-xs font-medium rounded-sm flex items-center gap-1 transition-colors ${
                                moverTab === "losers"
                                    ? "bg-negative-subtle text-negative font-semibold"
                                    : "text-text-tertiary hover:text-text-primary"
                            }`}
                        >
                            <TrendingDown size={12} /> Losers
                        </button>
                    </div>
                </div>

                {moversList.length === 0 ? (
                    <p className="text-sm text-text-tertiary py-6 text-center">No market mover data available.</p>
                ) : (
                    <div className="divide-y divide-border-primary/50">
                        {moversList.map((coin) => {
                            const isUp = coin.price_change_percentage_24h >= 0;
                            return (
                                <button
                                    key={coin.id}
                                    type="button"
                                    onClick={() => onSelectCoin(coin.id)}
                                    className="w-full py-2.5 px-2 hover:bg-surface-tertiary/60 rounded-sm transition-colors flex items-center justify-between gap-3 text-left"
                                >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <img src={coin.image} alt={coin.name} className="w-5 h-5 rounded-full shrink-0" />
                                        <span className="text-sm font-medium text-text-primary truncate">{coin.name}</span>
                                        <span className="text-xs font-mono text-text-tertiary uppercase">{coin.symbol}</span>
                                    </div>
                                    <div className="flex items-center gap-4 shrink-0">
                                        <span className="font-mono text-xs text-text-secondary">
                                            {formatMoney(coin.current_price)}
                                        </span>
                                        <span
                                            className={`font-mono text-xs font-semibold min-w-[58px] text-right ${
                                                isUp ? "text-positive" : "text-negative"
                                            }`}
                                        >
                                            {isUp ? "+" : ""}
                                            {coin.price_change_percentage_24h.toFixed(2)}%
                                        </span>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
};

export default MarketSentimentCard;
