import cron from "node-cron";
import { coinGeckoApi, searchCoins, getCoinDetail } from "./coinGecko.service";
import { setPersistentCache } from "./cache.service";
import { MarketCoin } from "../types/coinsData.types";
import { checkAndTriggerAllAlerts } from "./alerts.service";

const CHART_COINS = ["bitcoin", "ethereum", "binancecoin", "solana", "ripple"];
const COMMON_SEARCH_QUERIES = ["bitcoin", "ethereum", "solana", "ripple", "dogecoin"];

/**
 * Fast 5-minute refresh: fetches only Top 100 coins (with sparklines & 1h/24h/7d)
 * and Global stats (2 CoinGecko requests total).
 */
export const refreshCoreMarketCache = async (): Promise<MarketCoin[]> => {
    console.log("[Cron] Starting core market data refresh...");
    let topCoins: MarketCoin[] = [];

    try {
        const response = await coinGeckoApi.get<MarketCoin[]>("/coins/markets", {
            params: {
                vs_currency: "usd",
                order: "market_cap_desc",
                per_page: 100,
                page: 1,
                sparkline: true,
                price_change_percentage: "1h,24h,7d",
            },
        });
        if (response.data && Array.isArray(response.data)) {
            topCoins = response.data;
            await setPersistentCache("topCoins:100", response.data, {
                ttlMs: 300_000, // 5 min TTL
                staleTtlMs: 1000 * 60 * 60 * 6, // 6h stale grace
            });
            console.log("[Cron] Cached Top 100 coins.");
        }
    } catch (error: any) {
        console.error("[Cron] Failed to fetch top coins:", error.message || error);
    }

    try {
        const response = await coinGeckoApi.get("/global");
        if (response.data) {
            await setPersistentCache("global", response.data, {
                ttlMs: 300_000, // 5 min TTL
                staleTtlMs: 1000 * 60 * 60 * 6,
            });
            console.log("[Cron] Cached global market data.");
        }
    } catch (error: any) {
        console.error("[Cron] Failed to fetch global data:", error.message || error);
    }

    return topCoins;
};

/**
 * Extended 30-minute refresh: pre-warms Top 10 coin details, 7D charts, and common search queries.
 * Separated from the 5-minute loop to save ~75% of monthly CoinGecko free-tier quota.
 */
export const refreshExtendedMarketCache = async (preloadedTopCoins?: MarketCoin[]): Promise<void> => {
    console.log("[Cron] Starting extended market data pre-warm...");

    const top10Ids = (preloadedTopCoins && preloadedTopCoins.length > 0)
        ? preloadedTopCoins.slice(0, 10).map((c) => c.id)
        : ["bitcoin", "ethereum", "tether", "binancecoin", "solana", "ripple", "usd-coin", "cardano", "dogecoin", "tron"];

    for (const coinId of top10Ids) {
        try {
            await getCoinDetail(coinId);
            await new Promise((resolve) => setTimeout(resolve, 1000));
        } catch (err: any) {
            console.error(`[Cron] Failed to pre-warm detail for ${coinId}:`, err.message || err);
        }
    }

    for (const coinId of CHART_COINS) {
        try {
            const response = await coinGeckoApi.get(`/coins/${coinId}/market_chart`, {
                params: {
                    vs_currency: "usd",
                    days: 7,
                },
            });
            if (response.data) {
                await setPersistentCache(`marketChart:${coinId}:7`, response.data, {
                    ttlMs: 1_800_000, // 30 min TTL
                    staleTtlMs: 1000 * 60 * 60 * 6,
                });
                console.log(`[Cron] Cached 7d market chart for ${coinId}.`);
            }
            await new Promise((resolve) => setTimeout(resolve, 2000));
        } catch (error: any) {
            console.error(`[Cron] Failed to fetch chart for ${coinId}:`, error.message || error);
        }
    }

    for (const query of COMMON_SEARCH_QUERIES) {
        try {
            await searchCoins(query);
            await new Promise((resolve) => setTimeout(resolve, 1000));
        } catch (error: any) {
            console.error(`[Cron] Failed to pre-warm search for "${query}":`, error.message || error);
        }
    }

    console.log("[Cron] Extended market data pre-warm complete.");
};

export const refreshMarketDataCache = async (): Promise<void> => {
    const topCoins = await refreshCoreMarketCache();
    await refreshExtendedMarketCache(topCoins);
};

export const startCronJobs = (): void => {
    console.log("[Cron] Initializing cron scheduler...");

    // Fast core refresh every 5 minutes (Top 100 + Global)
    cron.schedule("*/5 * * * *", async () => {
        try {
            await refreshCoreMarketCache();
        } catch (error) {
            console.error("[Cron] Error in core cache refresh:", error);
        }
    });

    // Heavy pre-warm every 30 minutes (Details, Charts, Search)
    cron.schedule("*/30 * * * *", async () => {
        try {
            await refreshExtendedMarketCache();
        } catch (error) {
            console.error("[Cron] Error in extended cache refresh:", error);
        }
    });

    // Alerts evaluation every 1 minute
    cron.schedule("* * * * *", async () => {
        try {
            await checkAndTriggerAllAlerts();
        } catch (error) {
            console.error("[Cron] Error in alerts check:", error);
        }
    });

    // Run full warm-up and alert check once on startup
    refreshMarketDataCache().then(async () => {
        await checkAndTriggerAllAlerts();
    }).catch((err) => {
        console.error("[Cron] Error running initial market cache refresh & alert evaluation:", err);
    });
};
