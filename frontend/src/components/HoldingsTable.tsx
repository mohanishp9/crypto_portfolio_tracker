import { useMemo } from "react";
import type { HoldingStat, PortfolioStatsResponse } from "../types/portfolio.types";
import type { TopCoin } from "../types/coin.types";
import { useLivePrices } from "../context/LivePriceContext";
import { useCurrency } from "../context/CurrencyContext";
import { usePrivacy } from "../context/PrivacyContext";
import { useGetTopCoinsQuery } from "../services/portfolioApi";
import { TableRowSkeleton } from "./common/Skeleton";
import Sparkline from "./common/Sparkline";

interface HoldingsTableProps {
    statsData?: PortfolioStatsResponse;
    onSelectCoin: (coinId: string) => void;
    isLoading?: boolean;
}

const HoldingsTable = ({ statsData, onSelectCoin, isLoading }: HoldingsTableProps) => {
    const holdings = statsData?.portfolio ?? [];
    const { livePrices } = useLivePrices();
    const { formatMoney } = useCurrency();
    const { maskValue } = usePrivacy();
    const { data: topCoinsData } = useGetTopCoinsQuery();

    const marketById = useMemo(() => {
        const map = new Map<string, TopCoin>();
        for (const coin of topCoinsData?.coins ?? []) {
            map.set(coin.id, coin);
        }
        return map;
    }, [topCoinsData]);

    return (
        <div className="overflow-hidden rounded-sm bg-surface-secondary border border-border-primary">
            <div className="p-5 border-b border-border-primary">
                <h3 className="font-semibold text-lg text-text-primary tracking-tight">
                    Portfolio Holdings
                </h3>
                <p className="mt-1 text-xs text-text-secondary">
                    Allocation, cost basis, and return by coin
                </p>
            </div>

            <div className="overflow-x-auto custom-scrollbar">
                <table className="min-w-full">
                    <thead>
                        <tr className="border-b border-border-primary bg-surface-secondary/50">
                            <th scope="col" className="px-5 py-3 text-left text-xs font-medium text-text-tertiary">
                                Coin
                            </th>
                            <th scope="col" className="px-5 py-3 text-right text-xs font-medium text-text-secondary">
                                Quantity
                            </th>
                            <th scope="col" className="px-5 py-3 text-right text-xs font-medium text-text-secondary">
                                Avg Cost
                            </th>
                            <th scope="col" className="px-5 py-3 text-right text-xs font-medium text-text-secondary">
                                Current Price
                            </th>
                            <th scope="col" className="px-5 py-3 text-right text-xs font-medium text-text-secondary">
                                7D Trend
                            </th>
                            <th scope="col" className="px-5 py-3 text-right text-xs font-medium text-text-secondary">
                                Allocation
                            </th>
                            <th scope="col" className="px-5 py-3 text-right text-xs font-medium text-text-secondary">
                                Value
                            </th>
                            <th scope="col" className="px-5 py-3 text-right text-xs font-medium text-text-secondary">
                                Unrealized PnL
                            </th>
                            <th scope="col" className="px-5 py-3 text-right text-xs font-medium text-text-secondary">
                                Realized PnL
                            </th>
                            <th scope="col" className="px-5 py-3 text-right text-xs font-medium text-text-secondary">
                                Return
                            </th>
                        </tr>
                    </thead>

                    <tbody className="divide-y divide-border-primary/50">
                        {isLoading ? (
                            <>
                                <TableRowSkeleton columnsCount={10} />
                                <TableRowSkeleton columnsCount={10} />
                                <TableRowSkeleton columnsCount={10} />
                            </>
                        ) : (
                            <>
                                {holdings.map((holding: HoldingStat) => {
                                    const liveData = livePrices[holding.coinId];
                                    const marketCoin = marketById.get(holding.coinId);
                                    const currentPrice = liveData ? liveData.price : holding.currentPrice;
                                    const priceChange24h = liveData ? liveData.priceChange24h : holding.priceChange24h;
                                    const change1h = marketCoin?.price_change_percentage_1h_in_currency;
                                    const change7d = marketCoin?.price_change_percentage_7d_in_currency;
                                    const value = holding.quantity * currentPrice;
                                    const unrealizedProfit = value - holding.totalCost;
                                    const isProfit = unrealizedProfit >= 0;
                                    const isRealizedProfit = (holding.realizedProfit ?? 0) >= 0;
                                    const totalReturn = holding.totalCost > 0 ? (unrealizedProfit / holding.totalCost) * 100 : 0;

                                    return (
                                        <tr
                                            key={holding.coinId}
                                            className="group transition-colors duration-150 hover:bg-surface-tertiary"
                                        >
                                            <td className="px-5 py-3 whitespace-nowrap">
                                                <button
                                                    type="button"
                                                    onClick={() => onSelectCoin(holding.coinId)}
                                                    className="flex flex-col text-left focus:outline-none"
                                                >
                                                    <span className="font-medium text-sm text-text-primary group-hover:text-white transition-colors">
                                                        {holding.coinName}
                                                    </span>
                                                    <span className="text-xs font-mono text-text-tertiary uppercase mt-0.5">
                                                        {holding.coinSymbol}
                                                    </span>
                                                </button>
                                            </td>

                                            <td className="px-5 py-3 whitespace-nowrap text-right font-mono text-sm text-text-secondary">
                                                {maskValue(holding.quantity.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 6 }))}
                                            </td>

                                            <td className="px-5 py-3 whitespace-nowrap text-right font-mono text-sm text-text-secondary">
                                                {maskValue(formatMoney(holding.avgBuyPrice))}
                                            </td>

                                            <td
                                                key={`${holding.coinId}-${liveData?.updateKey ?? 0}`}
                                                className="px-5 py-3 whitespace-nowrap text-right"
                                            >
                                                <div className={`font-mono text-sm text-text-primary ${liveData?.direction === "up" ? "flash-up" : liveData?.direction === "down" ? "flash-down" : ""}`}>
                                                    {formatMoney(currentPrice)}
                                                </div>
                                                <div className={`font-mono text-xs mt-0.5 ${priceChange24h >= 0 ? "text-positive" : "text-negative"}`}>
                                                    {priceChange24h >= 0 ? "+" : ""}
                                                    {priceChange24h.toFixed(2)}% 24H
                                                    {typeof change1h === "number" && (
                                                        <span className={`ml-1.5 ${change1h >= 0 ? "text-positive" : "text-negative"}`}>
                                                            ({change1h >= 0 ? "+" : ""}{change1h.toFixed(1)}% 1H)
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-5 py-3 whitespace-nowrap text-right">
                                                <div className="inline-flex flex-col items-end">
                                                    <Sparkline
                                                        data={marketCoin?.sparkline_in_7d?.price}
                                                        width={68}
                                                        height={22}
                                                        positive={typeof change7d === "number" ? change7d >= 0 : undefined}
                                                    />
                                                    {typeof change7d === "number" && (
                                                        <span className={`font-mono text-[11px] mt-0.5 ${change7d >= 0 ? "text-positive" : "text-negative"}`}>
                                                            {change7d >= 0 ? "+" : ""}{change7d.toFixed(2)}%
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-5 py-3 whitespace-nowrap text-right font-mono text-sm text-text-tertiary">
                                                {holding.allocationPercent.toFixed(1)}%
                                            </td>

                                            <td className="px-5 py-3 whitespace-nowrap text-right">
                                                <span className="font-mono text-sm font-medium text-text-primary">
                                                    {maskValue(formatMoney(value))}
                                                </span>
                                            </td>

                                            <td className="px-5 py-3 whitespace-nowrap text-right">
                                                <span className={`inline-flex items-center px-2 py-0.5 rounded-md font-mono text-xs font-medium bg-surface-primary border ${isProfit ? "text-positive border-positive/20" : "text-negative border-negative/20"}`}>
                                                    {maskValue(formatMoney(unrealizedProfit, { signed: true, maximumFractionDigits: 2 }))}
                                                </span>
                                            </td>

                                            <td className="px-5 py-3 whitespace-nowrap text-right">
                                                <span className={`inline-flex items-center px-2 py-0.5 rounded-md font-mono text-xs font-medium bg-surface-primary border ${isRealizedProfit ? "text-positive border-positive/20" : "text-negative border-negative/20"}`}>
                                                    {maskValue(formatMoney(holding.realizedProfit ?? 0, { signed: true, maximumFractionDigits: 2 }))}
                                                </span>
                                            </td>

                                            <td className="px-5 py-3 whitespace-nowrap text-right">
                                                <span className={`font-mono text-sm font-medium ${totalReturn >= 0 ? "text-positive" : "text-negative"}`}>
                                                    {totalReturn >= 0 ? "+" : ""}
                                                    {totalReturn.toFixed(2)}%
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })}

                                {holdings.length === 0 && (
                                    <tr>
                                        <td colSpan={10} className="px-5 py-16 text-center">
                                            <p className="text-lg font-medium text-text-tertiary">
                                                No holdings yet
                                            </p>
                                            <p className="text-sm text-text-tertiary mt-2">
                                                Add a transaction or import your CSV to unlock allocation and performance views
                                            </p>
                                        </td>
                                    </tr>
                                )}
                            </>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default HoldingsTable;
