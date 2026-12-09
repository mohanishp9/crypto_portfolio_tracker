import { useMemo, useState } from "react";
import { useGetTopCoinsQuery } from "../services/portfolioApi";
import type { TopCoin } from "../types/coin.types";
import { useLivePrices } from "../context/LivePriceContext";
import { useCurrency } from "../context/CurrencyContext";
import { TopCoinSkeleton } from "./common/Skeleton";
import Sparkline from "./common/Sparkline";
import { Activity, Search } from "lucide-react";

const TopCoinsList = ({ onSelectCoin }: { onSelectCoin: (coinId: string) => void }) => {
    const { data, isLoading, error } = useGetTopCoinsQuery();
    const { livePrices } = useLivePrices();
    const { formatMoney } = useCurrency();
    const [searchQuery, setSearchQuery] = useState("");
    const [showAll, setShowAll] = useState(false);

    const filteredCoins = useMemo(() => {
        const list = data?.coins ?? [];
        const q = searchQuery.trim().toLowerCase();
        const matches = q
            ? list.filter(
                  (c) => c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q)
              )
            : list;
        return showAll || q ? matches : matches.slice(0, 20);
    }, [data?.coins, searchQuery, showAll]);

    const totalLoaded = data?.coins?.length ?? 0;

    return (
        <div className="bg-surface-secondary border border-border-primary rounded-sm overflow-hidden">
            <div className="px-6 py-5 border-b border-border-primary flex flex-wrap items-center justify-between gap-4">
                <div>
                    <p className="text-xs font-medium text-text-tertiary flex items-center gap-2 mb-1">
                        <Activity size={12} className="text-accent" /> Live Market
                    </p>
                    <h3 className="font-semibold text-lg text-text-primary tracking-tight">
                        {showAll || searchQuery.trim()
                            ? `Top ${totalLoaded || 100} Cryptocurrencies`
                            : "Top 20 Cryptocurrencies"}
                    </h3>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <div className="relative">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Filter coins..."
                            className="w-48 sm:w-56 bg-surface-primary border border-border-primary rounded-sm text-xs text-text-primary placeholder-text-tertiary pl-8 pr-3 py-2 focus:outline-none focus:border-accent transition-colors"
                        />
                    </div>
                    {!searchQuery.trim() && totalLoaded > 20 && (
                        <button
                            type="button"
                            onClick={() => setShowAll((prev) => !prev)}
                            className="px-3 py-2 bg-surface-primary border border-border-primary hover:border-accent rounded-sm text-xs font-medium text-text-secondary hover:text-text-primary transition-colors"
                        >
                            {showAll ? "Show Top 20" : `View All (${totalLoaded})`}
                        </button>
                    )}
                </div>
            </div>

            {isLoading && (
                <div className="p-2">
                    <TopCoinSkeleton />
                    <TopCoinSkeleton />
                    <TopCoinSkeleton />
                    <TopCoinSkeleton />
                    <TopCoinSkeleton />
                </div>
            )}

            {error && (
                <div className="flex items-center justify-center p-10">
                    <p className="text-xs text-negative text-center">Market data unavailable</p>
                </div>
            )}

            {data?.coins && (
                <div className="overflow-x-auto custom-scrollbar max-h-[540px] overflow-y-auto">
                    <table className="min-w-full">
                        <thead className="sticky top-0 bg-surface-secondary border-b border-border-primary z-10">
                            <tr className="text-xs font-medium text-text-tertiary">
                                <th className="px-5 py-3 text-left w-10">#</th>
                                <th className="px-5 py-3 text-left">Asset</th>
                                <th className="px-5 py-3 text-right">Price</th>
                                <th className="px-5 py-3 text-right hidden sm:table-cell">1H</th>
                                <th className="px-5 py-3 text-right">24H</th>
                                <th className="px-5 py-3 text-right hidden md:table-cell">7D</th>
                                <th className="px-5 py-3 text-right hidden sm:table-cell">7D Trend</th>
                                <th className="px-5 py-3 text-right hidden lg:table-cell">Market Cap</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border-primary/50">
                            {filteredCoins.map((coin: TopCoin) => {
                                const liveData = livePrices[coin.id];
                                const currentPrice = liveData ? liveData.price : coin.current_price;
                                const change24h = liveData ? liveData.priceChange24h : coin.price_change_percentage_24h;
                                const change1h = coin.price_change_percentage_1h_in_currency;
                                const change7d = coin.price_change_percentage_7d_in_currency;

                                return (
                                    <tr
                                        key={`${coin.id}-${liveData?.updateKey ?? 0}`}
                                        onClick={() => onSelectCoin(coin.id)}
                                        className={`cursor-pointer transition-colors hover:bg-surface-tertiary ${
                                            liveData?.direction === "up"
                                                ? "flash-up"
                                                : liveData?.direction === "down"
                                                  ? "flash-down"
                                                  : ""
                                        }`}
                                    >
                                        <td className="px-5 py-3 text-xs font-mono text-text-tertiary">
                                            {coin.market_cap_rank}
                                        </td>
                                        <td className="px-5 py-3 whitespace-nowrap">
                                            <div className="flex items-center gap-3">
                                                <img src={coin.image} alt={coin.name} className="w-6 h-6 rounded-full shrink-0" />
                                                <div>
                                                    <div className="text-sm font-medium text-text-primary">{coin.name}</div>
                                                    <div className="text-xs font-mono text-text-tertiary uppercase">
                                                        {coin.symbol}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-5 py-3 text-right font-mono text-sm text-text-primary whitespace-nowrap">
                                            {formatMoney(currentPrice)}
                                        </td>
                                        <td className="px-5 py-3 text-right font-mono text-xs whitespace-nowrap hidden sm:table-cell">
                                            {typeof change1h === "number" ? (
                                                <span className={change1h >= 0 ? "text-positive" : "text-negative"}>
                                                    {change1h >= 0 ? "+" : ""}
                                                    {change1h.toFixed(2)}%
                                                </span>
                                            ) : (
                                                <span className="text-text-tertiary">—</span>
                                            )}
                                        </td>
                                        <td className="px-5 py-3 text-right font-mono text-xs font-medium whitespace-nowrap">
                                            <span className={change24h >= 0 ? "text-positive" : "text-negative"}>
                                                {change24h >= 0 ? "+" : ""}
                                                {change24h.toFixed(2)}%
                                            </span>
                                        </td>
                                        <td className="px-5 py-3 text-right font-mono text-xs whitespace-nowrap hidden md:table-cell">
                                            {typeof change7d === "number" ? (
                                                <span className={change7d >= 0 ? "text-positive" : "text-negative"}>
                                                    {change7d >= 0 ? "+" : ""}
                                                    {change7d.toFixed(2)}%
                                                </span>
                                            ) : (
                                                <span className="text-text-tertiary">—</span>
                                            )}
                                        </td>
                                        <td className="px-5 py-3 text-right hidden sm:table-cell">
                                            <div className="inline-flex justify-end">
                                                <Sparkline
                                                    data={coin.sparkline_in_7d?.price}
                                                    width={72}
                                                    height={22}
                                                    positive={typeof change7d === "number" ? change7d >= 0 : undefined}
                                                />
                                            </div>
                                        </td>
                                        <td className="px-5 py-3 text-right font-mono text-xs text-text-secondary whitespace-nowrap hidden lg:table-cell">
                                            {coin.market_cap ? formatMoney(coin.market_cap, { compact: true }) : "—"}
                                        </td>
                                    </tr>
                                );
                            })}
                            {filteredCoins.length === 0 && (
                                <tr>
                                    <td colSpan={8} className="px-5 py-10 text-center text-xs text-text-tertiary">
                                        No coins matched &ldquo;{searchQuery}&rdquo;.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};

export default TopCoinsList;
