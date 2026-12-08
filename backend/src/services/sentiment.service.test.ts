import { getMarketOverview } from "./sentiment.service";
import { redis } from "../config/redis";
import { getTopCoins } from "./coinGecko.service";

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
    getTopCoins: jest.fn(),
}));

const MockedRedis = redis as jest.Mocked<any>;
const MockedGetTopCoins = getTopCoins as jest.MockedFunction<typeof getTopCoins>;

describe("Sentiment Service Tests", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("returns cached Fear & Greed index and derives top 5 gainers/losers from topCoins", async () => {
        MockedRedis.get.mockResolvedValueOnce(
            JSON.stringify([
                { value: 68, classification: "Greed", timestamp: "2026-12-08T00:00:00.000Z" },
                { value: 62, classification: "Greed", timestamp: "2026-12-07T00:00:00.000Z" },
            ])
        );

        const sampleCoins = Array.from({ length: 12 }, (_, idx) => ({
            id: `coin-${idx}`,
            name: `Coin ${idx}`,
            symbol: `c${idx}`,
            image: "",
            current_price: 10 + idx,
            market_cap: 1000 - idx,
            market_cap_rank: idx + 1,
            price_change_percentage_24h: idx - 5, // ranges from -5 to +6
        }));

        MockedGetTopCoins.mockResolvedValueOnce({
            data: sampleCoins,
            lastUpdated: "2026-12-08T12:00:00.000Z",
            stale: false,
        });

        const overview = await getMarketOverview();

        expect(overview.fearGreed.current?.value).toBe(68);
        expect(overview.fearGreed.history).toHaveLength(2);
        expect(overview.movers.gainers).toHaveLength(5);
        expect(overview.movers.losers).toHaveLength(5);
        expect(overview.movers.gainers[0].price_change_percentage_24h).toBe(6);
        expect(overview.movers.losers[0].price_change_percentage_24h).toBe(-5);
    });
});
