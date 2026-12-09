import { generateTaxReport } from "./tax.service";
import Transaction from "../models/Transaction.model";
import { buildPortfolioMatch } from "./portfolio.service";

jest.mock("../models/Transaction.model");
jest.mock("./portfolio.service", () => ({
    buildPortfolioMatch: jest.fn(),
}));

const MockedTransaction = Transaction as jest.Mocked<typeof Transaction>;
const MockedBuildPortfolioMatch = buildPortfolioMatch as jest.MockedFunction<typeof buildPortfolioMatch>;

describe("Tax Service Tests (FIFO, LIFO, AVG)", () => {
    const sampleTxs = [
        {
            coinSymbol: "btc",
            type: "BUY",
            quantity: 1,
            price: 10000,
            fee: 0,
            timestamp: new Date("2025-01-01T00:00:00Z"),
        },
        {
            coinSymbol: "btc",
            type: "BUY",
            quantity: 1,
            price: 20000,
            fee: 0,
            timestamp: new Date("2025-02-01T00:00:00Z"),
        },
        {
            coinSymbol: "btc",
            type: "SELL",
            quantity: 1,
            price: 30000,
            fee: 0,
            timestamp: new Date("2025-03-01T00:00:00Z"),
        },
    ];

    beforeEach(() => {
        jest.clearAllMocks();
        MockedBuildPortfolioMatch.mockResolvedValue({ user: "user1" });
        (MockedTransaction.find as jest.Mock).mockReturnValue({
            sort: jest.fn().mockResolvedValue(sampleTxs),
        });
    });

    it("calculates FIFO realized gain using oldest lot ($10k -> $20k gain)", async () => {
        const csv = await generateTaxReport("user1", undefined, "FIFO");
        expect(csv).toContain("Method: FIFO");
        expect(csv).toContain("30000.00,10000.00,20000.00,SHORT");
    });

    it("calculates LIFO realized gain using newest lot ($20k -> $10k gain)", async () => {
        const csv = await generateTaxReport("user1", undefined, "LIFO");
        expect(csv).toContain("Method: LIFO");
        expect(csv).toContain("30000.00,20000.00,10000.00,SHORT");
    });

    it("calculates AVG realized gain using pooled cost ($15k -> $15k gain)", async () => {
        const csv = await generateTaxReport("user1", undefined, "AVG");
        expect(csv).toContain("Method: AVG");
        expect(csv).toContain("30000.00,15000.00,15000.00,SHORT");
    });
});
