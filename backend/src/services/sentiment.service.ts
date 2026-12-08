import axios from "axios";
import { redis } from "../config/redis";
import { getCachedOrFetch } from "./cache.service";
import { getTopCoins } from "./coinGecko.service";
import { MarketCoin } from "../types/coinsData.types";

export interface FearGreedEntry {
    value: number;
    classification: string;
    timestamp: string;
}

export interface MarketOverviewResponse {
    fearGreed: {
        current: FearGreedEntry | null;
        history: FearGreedEntry[];
        stale: boolean;
    };
    movers: {
        gainers: MarketCoin[];
        losers: MarketCoin[];
        lastUpdated: string;
        stale: boolean;
    };
}

const FNG_REDIS_KEY = "market:fear_greed";
const FNG_CACHE_KEY = "market:fear_greed";
const FNG_TTL_SECONDS = 60 * 60; // 1 hour
const FNG_TTL_MS = FNG_TTL_SECONDS * 1000;
const FNG_STALE_MS = 24 * 60 * 60 * 1000;

interface AlternativeFngRaw {
    data?: Array<{
        value: string;
        value_classification: string;
        timestamp: string;
    }>;
}

const fetchFearGreedFromApi = async (): Promise<FearGreedEntry[]> => {
    const response = await axios.get<AlternativeFngRaw>("https://api.alternative.me/fng/?limit=7", {
        timeout: 5000,
    });

    const list = response.data?.data;
    if (!Array.isArray(list) || list.length === 0) {
        throw new Error("Invalid Fear & Greed API payload");
    }

    return list.map((item) => ({
        value: Number(item.value),
        classification: item.value_classification,
        timestamp: new Date(Number(item.timestamp) * 1000).toISOString(),
    }));
};

const getFearGreedData = async (): Promise<{ history: FearGreedEntry[]; stale: boolean }> => {
    if (redis) {
        try {
            const cached = await redis.get(FNG_REDIS_KEY);
            if (cached) {
                const parsed = JSON.parse(cached) as FearGreedEntry[];
                if (Array.isArray(parsed) && parsed.length > 0) {
                    return { history: parsed, stale: false };
                }
            }
        } catch {
            // Fall through to persistent cache
        }
    }

    try {
        const result = await getCachedOrFetch(
            FNG_CACHE_KEY,
            { ttlMs: FNG_TTL_MS, staleTtlMs: FNG_STALE_MS },
            fetchFearGreedFromApi
        );

        if (redis && !result.stale) {
            try {
                await redis.setex(FNG_REDIS_KEY, FNG_TTL_SECONDS, JSON.stringify(result.data));
            } catch {
                // Ignore Redis write failure
            }
        }

        return { history: result.data, stale: result.stale };
    } catch (err: unknown) {
        console.warn("[Sentiment Service] Fear & Greed fetch failed:", err instanceof Error ? err.message : err);
        return { history: [], stale: true };
    }
};

export const getMarketOverview = async (): Promise<MarketOverviewResponse> => {
    const [fearGreedResult, topCoinsResult] = await Promise.all([
        getFearGreedData(),
        getTopCoins(100),
    ]);

    const validCoins = (topCoinsResult.data || []).filter(
        (c) => typeof c.price_change_percentage_24h === "number"
    );

    const sortedDesc = [...validCoins].sort(
        (a, b) => b.price_change_percentage_24h - a.price_change_percentage_24h
    );

    const gainers = sortedDesc.slice(0, 5);
    const losers = sortedDesc.slice(-5).reverse();

    return {
        fearGreed: {
            current: fearGreedResult.history[0] ?? null,
            history: fearGreedResult.history,
            stale: fearGreedResult.stale,
        },
        movers: {
            gainers,
            losers,
            lastUpdated: topCoinsResult.lastUpdated,
            stale: topCoinsResult.stale,
        },
    };
};
