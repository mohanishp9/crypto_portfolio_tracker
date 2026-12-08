import axios from "axios";
import { redis } from "../config/redis";
import { getCachedOrFetch } from "./cache.service";
import { getCurrentPrice } from "./coinGecko.service";

export type SupportedCurrency = "USD" | "EUR" | "INR" | "GBP" | "BTC" | "ETH";

export interface FxRatesResponse {
    base: "USD";
    rates: Record<SupportedCurrency, number>;
    lastUpdated: string;
    stale: boolean;
}

const FX_REDIS_KEY = "fx:usd_fiat_rates";
const FX_CACHE_KEY = "fx:usd_fiat_rates";
const FX_TTL_SECONDS = 6 * 60 * 60; // 6 hours
const FX_TTL_MS = FX_TTL_SECONDS * 1000;
const FX_STALE_MS = 48 * 60 * 60 * 1000; // 48 hours stale grace

// Conservative fallback rates used only if both Frankfurter and persistent cache fail
const FALLBACK_FIAT_RATES = {
    EUR: 0.92,
    INR: 84.5,
    GBP: 0.79,
};

const fetchFiatRatesFromFrankfurter = async (): Promise<{ EUR: number; INR: number; GBP: number }> => {
    const response = await axios.get<{ rates: { EUR?: number; INR?: number; GBP?: number } }>(
        "https://api.frankfurter.app/latest",
        {
            params: { from: "USD", to: "EUR,INR,GBP" },
            timeout: 5000,
        }
    );

    const rates = response.data?.rates;
    if (!rates || typeof rates.EUR !== "number" || typeof rates.INR !== "number" || typeof rates.GBP !== "number") {
        throw new Error("Invalid FX response shape from Frankfurter");
    }

    return {
        EUR: rates.EUR,
        INR: rates.INR,
        GBP: rates.GBP,
    };
};

export const getFxRates = async (): Promise<FxRatesResponse> => {
    let fiatRates = FALLBACK_FIAT_RATES;
    let lastUpdated = new Date().toISOString();
    let stale = false;

    // 1. Try fast Redis lookup first
    let gotFromRedis = false;
    if (redis) {
        try {
            const cached = await redis.get(FX_REDIS_KEY);
            if (cached) {
                const parsed = JSON.parse(cached) as { rates: typeof FALLBACK_FIAT_RATES; lastUpdated: string };
                if (parsed?.rates) {
                    fiatRates = parsed.rates;
                    lastUpdated = parsed.lastUpdated;
                    gotFromRedis = true;
                }
            }
        } catch {
            // Fall through to persistent cache / upstream
        }
    }

    // 2. Fallback to persistent Mongo cache + single-flight upstream fetch
    if (!gotFromRedis) {
        try {
            const result = await getCachedOrFetch(
                FX_CACHE_KEY,
                { ttlMs: FX_TTL_MS, staleTtlMs: FX_STALE_MS },
                fetchFiatRatesFromFrankfurter
            );
            fiatRates = result.data;
            lastUpdated = result.lastUpdatedAt.toISOString();
            stale = result.stale;

            if (redis && !result.stale) {
                try {
                    await redis.setex(
                        FX_REDIS_KEY,
                        FX_TTL_SECONDS,
                        JSON.stringify({ rates: fiatRates, lastUpdated })
                    );
                } catch {
                    // Ignore Redis write failures
                }
            }
        } catch (err: unknown) {
            console.warn("[FX Service] Using fallback fiat rates:", err instanceof Error ? err.message : err);
            stale = true;
        }
    }

    // 3. Derive BTC and ETH conversion rates from existing cached CoinGecko price endpoint (0 extra calls when warm)
    let btcPerUsd = 0;
    let ethPerUsd = 0;
    try {
        const cryptoPrices = await getCurrentPrice(["bitcoin", "ethereum"]);
        const btcUsd = cryptoPrices.data.bitcoin?.usd;
        const ethUsd = cryptoPrices.data.ethereum?.usd;
        if (typeof btcUsd === "number" && btcUsd > 0) btcPerUsd = 1 / btcUsd;
        if (typeof ethUsd === "number" && ethUsd > 0) ethPerUsd = 1 / ethUsd;
    } catch {
        // Leave as 0 if unavailable; frontend handles 0 gracefully
    }

    return {
        base: "USD",
        rates: {
            USD: 1,
            EUR: fiatRates.EUR,
            INR: fiatRates.INR,
            GBP: fiatRates.GBP,
            BTC: btcPerUsd,
            ETH: ethPerUsd,
        },
        lastUpdated,
        stale,
    };
};
