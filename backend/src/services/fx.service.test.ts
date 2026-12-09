import { getFxRates, getHistoricalFiatRate } from "./fx.service";
import { redis } from "../config/redis";
import { getCachedOrFetch } from "./cache.service";
import { getCurrentPrice } from "./coinGecko.service";

jest.mock("../config/redis", () => ({
    redis: {
        get: jest.fn(),
        setex: jest.fn(),
    },
}));

jest.mock("./cache.service", () => ({
    getCachedOrFetch: jest.fn(),
}));

jest.mock("./coinGecko.service", () => ({
    getCurrentPrice: jest.fn(),
}));

const MockedRedis = redis as jest.Mocked<any>;
const MockedGetCachedOrFetch = getCachedOrFetch as jest.MockedFunction<typeof getCachedOrFetch>;
const MockedGetCurrentPrice = getCurrentPrice as jest.MockedFunction<typeof getCurrentPrice>;

describe("FX Service Tests", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("returns cached Redis fiat rates and derived BTC/ETH rates", async () => {
        MockedRedis.get.mockResolvedValueOnce(
            JSON.stringify({
                rates: { EUR: 0.91, INR: 85.0, GBP: 0.78 },
                lastUpdated: "2026-12-08T12:00:00.000Z",
            })
        );
        MockedGetCurrentPrice.mockResolvedValueOnce({
            data: {
                bitcoin: { usd: 100000, usd_24h_change: 1.5 },
                ethereum: { usd: 4000, usd_24h_change: 2.0 },
            },
            lastUpdated: "2026-12-08T12:00:00.000Z",
            stale: false,
        });

        const result = await getFxRates();

        expect(result.base).toBe("USD");
        expect(result.stale).toBe(false);
        expect(result.rates.USD).toBe(1);
        expect(result.rates.EUR).toBe(0.91);
        expect(result.rates.INR).toBe(85.0);
        expect(result.rates.GBP).toBe(0.78);
        expect(result.rates.BTC).toBeCloseTo(1 / 100000);
        expect(result.rates.ETH).toBeCloseTo(1 / 4000);
        expect(MockedGetCachedOrFetch).not.toHaveBeenCalled();
    });

    it("falls back to persistent cache on Redis miss and caches in Redis", async () => {
        MockedRedis.get.mockResolvedValueOnce(null);
        MockedGetCachedOrFetch.mockResolvedValueOnce({
            data: { EUR: 0.93, INR: 84.2, GBP: 0.8 },
            lastUpdatedAt: new Date("2026-12-08T10:00:00.000Z"),
            stale: false,
        });
        MockedGetCurrentPrice.mockResolvedValueOnce({
            data: {
                bitcoin: { usd: 50000, usd_24h_change: 0 },
                ethereum: { usd: 2500, usd_24h_change: 0 },
            },
            lastUpdated: "2026-12-08T10:00:00.000Z",
            stale: false,
        });

        const result = await getFxRates();

        expect(result.rates.EUR).toBe(0.93);
        expect(MockedRedis.setex).toHaveBeenCalledTimes(1);
        expect(result.rates.BTC).toBeCloseTo(1 / 50000);
    });

    it("returns safe fallback rates if both Redis and persistent cache fail", async () => {
        const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => {});
        MockedRedis.get.mockRejectedValueOnce(new Error("Redis down"));
        MockedGetCachedOrFetch.mockRejectedValueOnce(new Error("Upstream down"));
        MockedGetCurrentPrice.mockRejectedValueOnce(new Error("CoinGecko down"));

        const result = await getFxRates();

        expect(result.stale).toBe(true);
        expect(result.rates.USD).toBe(1);
        expect(result.rates.INR).toBeGreaterThan(0);
        expect(result.rates.BTC).toBe(0);
        warnSpy.mockRestore();
    });

    it("returns 1 immediately for historical USD rate", async () => {
        const rate = await getHistoricalFiatRate(new Date("2024-06-15T00:00:00Z"), "USD");
        expect(rate).toBe(1);
        expect(MockedGetCachedOrFetch).not.toHaveBeenCalled();
    });

    it("fetches and caches historical ECB rate for past dates", async () => {
        MockedGetCachedOrFetch.mockResolvedValueOnce({
            data: { EUR: 0.93, INR: 83.55, GBP: 0.79 },
            lastUpdatedAt: new Date("2024-06-15T00:00:00Z"),
            stale: false,
        });

        const rate = await getHistoricalFiatRate(new Date("2024-06-15T12:00:00Z"), "INR");
        expect(rate).toBe(83.55);
        expect(MockedGetCachedOrFetch).toHaveBeenCalledWith(
            "fx:hist:2024-06-15",
            expect.any(Object),
            expect.any(Function)
        );
    });
});
