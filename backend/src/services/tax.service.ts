import Transaction from "../models/Transaction.model";
import { buildPortfolioMatch } from "./portfolio.service";

export type TaxMethod = "FIFO" | "LIFO" | "AVG";

export interface TaxEvent {
    asset: string;
    sellDate: string;
    buyDate: string;
    quantity: number;
    proceeds: number;
    costBasis: number;
    realizedGain: number;
    term: "SHORT" | "LONG";
}

interface BuyLot {
    quantity: number;
    price: number;
    fee: number;
    date: Date;
}

interface AvgPool {
    quantity: number;
    totalCostBasis: number;
    firstBuyDate: Date;
}

export const generateTaxReport = async (
    userId: string,
    targetYear?: number,
    method: TaxMethod = "FIFO",
    portfolioId?: string
): Promise<string> => {
    const filter = await buildPortfolioMatch(userId, portfolioId);
    const transactions = await Transaction.find(filter).sort({ timestamp: 1 });

    const holdings: Record<string, BuyLot[]> = {};
    const avgPools: Record<string, AvgPool> = {};
    const taxEvents: TaxEvent[] = [];

    for (const tx of transactions) {
        const coin = tx.coinSymbol.toUpperCase();
        if (!holdings[coin]) holdings[coin] = [];
        if (!avgPools[coin]) {
            avgPools[coin] = { quantity: 0, totalCostBasis: 0, firstBuyDate: tx.timestamp };
        }

        if (tx.type === "BUY") {
            if (method === "AVG") {
                const pool = avgPools[coin];
                if (pool.quantity <= 0.00000001) {
                    pool.firstBuyDate = tx.timestamp;
                }
                pool.quantity += tx.quantity;
                pool.totalCostBasis += (tx.quantity * tx.price) + (tx.fee || 0);
            } else {
                holdings[coin].push({
                    quantity: tx.quantity,
                    price: tx.price,
                    fee: tx.fee || 0,
                    date: tx.timestamp,
                });
            }
        } else if (tx.type === "SELL") {
            if (method === "AVG") {
                const pool = avgPools[coin];
                if (tx.quantity - pool.quantity > 0.00000001) {
                    throw new Error(`Data corruption: Insufficient buy history to match sell quantity for ${coin}.`);
                }
                const avgUnitCost = pool.quantity > 0 ? pool.totalCostBasis / pool.quantity : 0;
                const costBasis = tx.quantity * avgUnitCost;
                const proceeds = (tx.quantity * tx.price) - (tx.fee || 0);
                const realizedGain = proceeds - costBasis;
                const holdingMs = tx.timestamp.getTime() - pool.firstBuyDate.getTime();
                const term = holdingMs > 365 * 24 * 60 * 60 * 1000 ? "LONG" : "SHORT";

                const sellYear = tx.timestamp.getFullYear();
                if (!targetYear || sellYear === targetYear) {
                    taxEvents.push({
                        asset: coin,
                        sellDate: tx.timestamp.toISOString(),
                        buyDate: pool.firstBuyDate.toISOString(),
                        quantity: tx.quantity,
                        proceeds,
                        costBasis,
                        realizedGain,
                        term,
                    });
                }

                pool.quantity -= tx.quantity;
                pool.totalCostBasis -= costBasis;
                if (pool.quantity <= 0.00000001) {
                    pool.quantity = 0;
                    pool.totalCostBasis = 0;
                }
                continue;
            }

            let remainingToSell = tx.quantity;
            const currentSellFee = tx.fee || 0;
            const buyQueue = holdings[coin];

            while (remainingToSell > 0 && buyQueue.length > 0) {
                const lotIndex = method === "LIFO" ? buyQueue.length - 1 : 0;
                const lot = buyQueue[lotIndex];
                const amountFromLot = Math.min(remainingToSell, lot.quantity);

                const proportionOfBuy = amountFromLot / lot.quantity;
                const proportionOfSell = amountFromLot / tx.quantity;

                const chunkBuyFee = lot.fee * proportionOfBuy;
                const chunkSellFee = currentSellFee * proportionOfSell;

                const costBasis = (amountFromLot * lot.price) + chunkBuyFee;
                const proceeds = (amountFromLot * tx.price) - chunkSellFee;
                const realizedGain = proceeds - costBasis;

                const holdingMs = tx.timestamp.getTime() - lot.date.getTime();
                const term = holdingMs > 365 * 24 * 60 * 60 * 1000 ? "LONG" : "SHORT";

                const sellYear = tx.timestamp.getFullYear();
                if (!targetYear || sellYear === targetYear) {
                    taxEvents.push({
                        asset: coin,
                        sellDate: tx.timestamp.toISOString(),
                        buyDate: lot.date.toISOString(),
                        quantity: amountFromLot,
                        proceeds,
                        costBasis,
                        realizedGain,
                        term,
                    });
                }

                lot.quantity -= amountFromLot;
                lot.fee -= chunkBuyFee;
                remainingToSell -= amountFromLot;

                if (lot.quantity <= 0.00000001) {
                    if (method === "LIFO") {
                        buyQueue.pop();
                    } else {
                        buyQueue.shift();
                    }
                }
            }

            if (remainingToSell > 0.00000001) {
                throw new Error(`Data corruption: Insufficient buy history to match sell quantity for ${coin}. Missing ${remainingToSell} ${coin}.`);
            }
        }
    }

    let totalProceeds = 0;
    let totalCostBasis = 0;
    let totalGain = 0;
    let totalShortTerm = 0;
    let totalLongTerm = 0;

    let csv = `Method: ${method}\n`;
    csv += "Asset,Sell Date,Buy Date,Quantity,Proceeds (USD),Cost Basis (USD),Gain/Loss (USD),Term\n";
    for (const event of taxEvents) {
        totalProceeds += event.proceeds;
        totalCostBasis += event.costBasis;
        totalGain += event.realizedGain;
        if (event.term === "SHORT") totalShortTerm += event.realizedGain;
        if (event.term === "LONG") totalLongTerm += event.realizedGain;

        csv += `${event.asset},${event.sellDate},${event.buyDate},${event.quantity.toFixed(8)},${event.proceeds.toFixed(2)},${event.costBasis.toFixed(2)},${event.realizedGain.toFixed(2)},${event.term}\n`;
    }

    csv += `\n,,,TOTALS:,${totalProceeds.toFixed(2)},${totalCostBasis.toFixed(2)},${totalGain.toFixed(2)},\n`;
    csv += `\n,,,SHORT TERM GAIN:,,,,${totalShortTerm.toFixed(2)}\n`;
    csv += `,,,LONG TERM GAIN:,,,,${totalLongTerm.toFixed(2)}\n`;

    return csv;
};
