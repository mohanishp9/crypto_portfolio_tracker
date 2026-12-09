import { Request, Response } from "express";
import Transaction from "../models/Transaction.model";
import {
    addTransactionSchema,
    importTransactionsSchema,
    updateTransactionSchema,
} from "../utils/portfolioValidation";
import { asyncHandler } from "../utils/asyncHandler";
import { searchCoins } from "../services/coinGecko.service";
import { generateTaxReport, TaxMethod } from "../services/tax.service";
import { getHistoricalFiatRate, type FiatCurrency } from "../services/fx.service";
import User from "../models/User.model";
import {
    getPortfolioStatsForUser,
    getUserTransactions,
    getAllUserTransactions,
    validateTransactionSequence,
    validateTransactionTimeline,
    getPortfolioAnalyticsForUser,
    resolveTargetPortfolioId,
} from "../services/portfolio.service";

const ensureUserId = (req: Request) => {
    const userId = req.user?._id?.toString();
    if (!userId) {
        throw new Error("Not authenticated");
    }
    return userId;
};

const VALID_FIAT = new Set<FiatCurrency>(["USD", "EUR", "INR", "GBP"]);

const parseCsvTransactions = (csv: string) => {
    const lines = csv.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) {
        throw new Error("CSV must include a header row and at least one transaction");
    }

    const headers = lines[0].split(",").map((header) => header.trim().toLowerCase());
    const required = ["coinid", "coinname", "coinsymbol", "type", "quantity", "price"];

    for (const field of required) {
        if (!headers.includes(field)) {
            throw new Error(`CSV is missing required column: ${field}`);
        }
    }

    const getValue = (row: string[], field: string) => {
        const idx = headers.indexOf(field);
        return idx >= 0 ? (row[idx]?.trim() || "") : "";
    };

    return lines.slice(1).map((line) => {
        const row = line.split(",").map((part) => part.trim());
        const base = addTransactionSchema.parse({
            coinId: getValue(row, "coinid"),
            coinName: getValue(row, "coinname"),
            coinSymbol: getValue(row, "coinsymbol"),
            type: getValue(row, "type").toUpperCase(),
            quantity: Number(getValue(row, "quantity")),
            price: Number(getValue(row, "price")),
            fee: getValue(row, "fee") ? Number(getValue(row, "fee")) : 0,
            timestamp: getValue(row, "timestamp") || undefined,
        });

        const rawCurrency = (getValue(row, "originalcurrency") || getValue(row, "currency")).toUpperCase();
        const originalCurrency: FiatCurrency = VALID_FIAT.has(rawCurrency as FiatCurrency)
            ? (rawCurrency as FiatCurrency)
            : "USD";

        const rawOrigPrice = Number(getValue(row, "originalprice"));
        const rawOrigFeeStr = getValue(row, "originalfee");
        const rawOrigFee = rawOrigFeeStr !== "" ? Number(rawOrigFeeStr) : undefined;
        const rawFxRate = Number(getValue(row, "fxrateattx"));

        return {
            ...base,
            originalCurrency,
            originalPrice: Number.isFinite(rawOrigPrice) && rawOrigPrice > 0 ? rawOrigPrice : undefined,
            originalFee: rawOrigFee !== undefined && Number.isFinite(rawOrigFee) && rawOrigFee >= 0 ? rawOrigFee : undefined,
            fxRateAtTx: Number.isFinite(rawFxRate) && rawFxRate > 0 ? rawFxRate : undefined,
        };
    });
};

const getPortfolioController = asyncHandler(async (req: Request, res: Response) => {
    const userId = ensureUserId(req);
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const search = (req.query.search as string) || "";
    const portfolioId = (req.query.portfolioId as string) || undefined;
    const result = await getUserTransactions(userId, page, limit, search, portfolioId);

    res.status(200).json({
        success: true,
        ...result,
    });
});

const normalizeFiatFields = async (
    price: number,
    fee: number | undefined,
    currency: FiatCurrency | undefined,
    timestamp: Date
) => {
    const entryCurrency: FiatCurrency = currency ?? "USD";
    const safeFee = fee ?? 0;

    if (entryCurrency === "USD") {
        return {
            price,
            fee: safeFee,
            originalCurrency: "USD" as FiatCurrency,
            originalPrice: price,
            originalFee: safeFee,
            fxRateAtTx: 1,
        };
    }

    const fxRateAtTx = await getHistoricalFiatRate(timestamp, entryCurrency);
    return {
        price: price / fxRateAtTx,
        fee: safeFee / fxRateAtTx,
        originalCurrency: entryCurrency,
        originalPrice: price,
        originalFee: safeFee,
        fxRateAtTx,
    };
};

const addTransactionController = asyncHandler(async (req: Request, res: Response) => {
    const userId = ensureUserId(req);
    const { portfolioId, currency, ...payload } = addTransactionSchema.parse(req.body);
    const targetPortfolioId = await resolveTargetPortfolioId(userId, portfolioId);
    const txDate = payload.timestamp ?? new Date();
    const fiat = await normalizeFiatFields(payload.price, payload.fee, currency, txDate);

    const normalizedPayload = {
        ...payload,
        price: fiat.price,
        fee: fiat.fee,
        timestamp: txDate,
    };

    await validateTransactionTimeline(userId, normalizedPayload, undefined, String(targetPortfolioId));

    const transaction = await Transaction.create({
        user: userId,
        portfolio: targetPortfolioId,
        ...normalizedPayload,
        originalCurrency: fiat.originalCurrency,
        originalPrice: fiat.originalPrice,
        originalFee: fiat.originalFee,
        fxRateAtTx: fiat.fxRateAtTx,
    });

    res.status(201).json({
        success: true,
        transaction,
    });
});

const updateTransactionController = asyncHandler(async (req: Request, res: Response) => {
    const userId = ensureUserId(req);
    const { portfolioId, currency, ...payload } = updateTransactionSchema.parse(req.body);

    const existing = await Transaction.findOne({ _id: req.params.id, user: userId }).lean();
    if (!existing) {
        res.status(404);
        throw new Error("Transaction not found");
    }

    const targetPortfolioId = portfolioId
        ? await resolveTargetPortfolioId(userId, portfolioId)
        : existing.portfolio;

    const txDate = payload.timestamp ?? new Date();
    const fiat = await normalizeFiatFields(payload.price, payload.fee, currency, txDate);
    const normalizedPayload = {
        ...payload,
        price: fiat.price,
        fee: fiat.fee,
        timestamp: txDate,
    };

    await validateTransactionTimeline(
        userId,
        normalizedPayload,
        req.params.id,
        targetPortfolioId ? String(targetPortfolioId) : undefined
    );

    const transaction = await Transaction.findOneAndUpdate(
        { _id: req.params.id, user: userId },
        {
            ...normalizedPayload,
            originalCurrency: fiat.originalCurrency,
            originalPrice: fiat.originalPrice,
            originalFee: fiat.originalFee,
            fxRateAtTx: fiat.fxRateAtTx,
            ...(targetPortfolioId ? { portfolio: targetPortfolioId } : {}),
        },
        { new: true, runValidators: true }
    );

    res.status(200).json({
        success: true,
        transaction,
    });
});

const getPortfolioStatsController = asyncHandler(async (req: Request, res: Response) => {
    const userId = ensureUserId(req);
    const portfolioId = (req.query.portfolioId as string) || undefined;
    const stats = await getPortfolioStatsForUser(userId, portfolioId);

    return res.json({
        success: true,
        ...stats,
    });
});

const deleteTransactionController = asyncHandler(async (req: Request, res: Response) => {
    const userId = ensureUserId(req);

    const transaction = await Transaction.findOneAndDelete({
        _id: req.params.id,
        user: userId,
    });

    if (!transaction) {
        res.status(404);
        throw new Error("Transaction not found");
    }

    res.status(200).json({ success: true, id: req.params.id });
});

const searchCoinsController = asyncHandler(async (req: Request, res: Response) => {
    const coins = await searchCoins(req.query.query as string);
    res.status(200).json({
        success: true,
        coins: coins.data,
        lastUpdated: coins.lastUpdated,
        stale: coins.stale,
        staleReason: coins.staleReason,
    });
});

const exportTransactionsController = asyncHandler(async (req: Request, res: Response) => {
    const userId = ensureUserId(req);
    const portfolioId = (req.query.portfolioId as string) || undefined;
    const transactions = await getAllUserTransactions(userId, portfolioId);
    const rows = [
        "coinId,coinName,coinSymbol,type,quantity,price,fee,timestamp,originalCurrency,originalPrice,originalFee,fxRateAtTx",
        ...transactions.map((tx) => [
            tx.coinId,
            tx.coinName,
            tx.coinSymbol,
            tx.type,
            tx.quantity,
            tx.price,
            tx.fee ?? 0,
            new Date(tx.timestamp ?? new Date()).toISOString(),
            tx.originalCurrency ?? "USD",
            tx.originalPrice ?? tx.price,
            tx.originalFee ?? tx.fee ?? 0,
            tx.fxRateAtTx ?? 1,
        ].join(",")),
    ];

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", "attachment; filename=portfolio-transactions.csv");
    res.status(200).send(rows.join("\n"));
});

const importTransactionsController = asyncHandler(async (req: Request, res: Response) => {
    const userId = ensureUserId(req);
    const { csv, previewOnly, portfolioId } = importTransactionsSchema.parse(req.body);
    const rawParsed = parseCsvTransactions(csv);
    const targetPortfolioId = await resolveTargetPortfolioId(userId, portfolioId);

    const parsedTransactions = await Promise.all(
        rawParsed.map(async (tx) => {
            const txDate = tx.timestamp ?? new Date();
            // Case 1: Lossless backup CSV containing USD price + originalCurrency + fxRateAtTx
            if (tx.originalPrice && tx.fxRateAtTx) {
                return {
                    ...tx,
                    timestamp: txDate,
                    originalFee: tx.originalFee ?? tx.fee ?? 0,
                };
            }
            // Case 2: Manual CSV specifying non-USD currency without fxRateAtTx
            if (tx.originalCurrency !== "USD") {
                const fiat = await normalizeFiatFields(tx.price, tx.fee, tx.originalCurrency, txDate);
                return {
                    ...tx,
                    price: fiat.price,
                    fee: fiat.fee,
                    originalCurrency: fiat.originalCurrency,
                    originalPrice: fiat.originalPrice,
                    originalFee: fiat.originalFee,
                    fxRateAtTx: fiat.fxRateAtTx,
                    timestamp: txDate,
                };
            }
            // Case 3: Legacy/Exchange CSV in USD
            return {
                ...tx,
                originalCurrency: "USD" as FiatCurrency,
                originalPrice: tx.price,
                originalFee: tx.fee ?? 0,
                fxRateAtTx: 1,
                timestamp: txDate,
            };
        })
    );

    const seen = new Set<string>();
    for (const transaction of parsedTransactions) {
        const key = `${transaction.coinId}-${transaction.type}-${transaction.quantity}-${transaction.price}-${transaction.timestamp?.toISOString() || ""}`;
        if (seen.has(key)) {
            res.status(400);
            throw new Error("CSV contains duplicate transaction rows");
        }
        seen.add(key);
    }

    const existingTransactions = await getAllUserTransactions(userId, String(targetPortfolioId));
    validateTransactionSequence([...((existingTransactions as unknown) as typeof parsedTransactions), ...parsedTransactions]);

    if (previewOnly) {
        return res.status(200).json({
            success: true,
            preview: parsedTransactions,
            count: parsedTransactions.length,
        });
    }

    await Transaction.insertMany(parsedTransactions.map((transaction) => ({
        user: userId,
        portfolio: targetPortfolioId,
        ...transaction,
        timestamp: transaction.timestamp ?? new Date(),
    })));

    return res.status(201).json({
        success: true,
        count: parsedTransactions.length,
    });
});

const getPortfolioAnalyticsController = asyncHandler(async (req: Request, res: Response) => {
    const userId = ensureUserId(req);
    const portfolioId = (req.query.portfolioId as string) || undefined;
    const result = await getPortfolioAnalyticsForUser(userId, portfolioId);
    res.status(200).json({
        success: true,
        analytics: result.summary,
        performanceMetrics: result.performanceMetrics,
    });
});

const getTaxReportController = asyncHandler(async (req: Request, res: Response) => {
    const userId = ensureUserId(req);
    const year = req.query.year ? parseInt(req.query.year as string) : undefined;
    const rawMethod = ((req.query.method as string) || "FIFO").toUpperCase();
    const method: TaxMethod = rawMethod === "LIFO" || rawMethod === "AVG" ? rawMethod : "FIFO";
    const portfolioId = (req.query.portfolioId as string) || undefined;

    const csv = await generateTaxReport(userId, year, method, portfolioId);

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename=tax-report-${method.toLowerCase()}${year ? "-" + year : ""}.csv`);
    res.status(200).send(csv);
});

const getPublicPortfolioController = asyncHandler(async (req: Request, res: Response) => {
    const { shareId } = req.params;
    const owner = await User.findOne({
        "shareConfig.shareId": shareId,
        "shareConfig.enabled": true,
    })
        .select("_id name shareConfig")
        .lean();

    if (!owner) {
        res.status(404);
        throw new Error("Shared portfolio not found or sharing is disabled");
    }

    const stats = await getPortfolioStatsForUser(String(owner._id));
    const hideBalances = owner.shareConfig?.hideBalances ?? true;

    const firstChartValue = stats.chart[0]?.currentValue ?? 0;
    const normalizedChart = stats.chart.map((point) => ({
        capturedAt: point.capturedAt,
        returnPct: firstChartValue > 0
            ? Number((((point.currentValue - firstChartValue) / firstChartValue) * 100).toFixed(2))
            : 0,
        ...(hideBalances ? {} : { currentValue: point.currentValue }),
    }));

    return res.status(200).json({
        success: true,
        ownerName: owner.name,
        hideBalances,
        profitPercentage: stats.profitPercentage,
        ...(hideBalances
            ? {}
            : {
                  investment: stats.investment,
                  currentValue: stats.currentValue,
                  profitLoss: stats.profitLoss,
              }),
        portfolio: stats.portfolio.map((h) => ({
            coinId: h.coinId,
            coinName: h.coinName,
            coinSymbol: h.coinSymbol,
            currentPrice: h.currentPrice,
            priceChange24h: h.priceChange24h,
            allocationPercent: h.allocationPercent,
            totalReturn: h.totalReturn,
            ...(hideBalances
                ? {}
                : {
                      quantity: h.quantity,
                      value: h.value,
                      unrealizedProfit: h.unrealizedProfit,
                  }),
        })),
        chart: normalizedChart,
        lastUpdated: stats.lastUpdated,
    });
});

export {
    addTransactionController,
    deleteTransactionController,
    exportTransactionsController,
    getPortfolioController,
    getPortfolioStatsController,
    getPortfolioAnalyticsController,
    importTransactionsController,
    searchCoinsController,
    updateTransactionController,
    getTaxReportController,
    getPublicPortfolioController,
};
