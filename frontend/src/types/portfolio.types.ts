export type TransactionType = "BUY" | "SELL";
export type AlertDirection = "ABOVE" | "BELOW";
export type TaxMethod = "FIFO" | "LIFO" | "AVG";

export interface PortfolioAccount {
    _id: string;
    name: string;
    description?: string;
    isDefault: boolean;
    createdAt?: string;
}

export interface PortfoliosResponse {
    success: boolean;
    portfolios: PortfolioAccount[];
}

export interface ShareConfig {
    enabled: boolean;
    shareId: string | null;
    hideBalances: boolean;
}

export interface PublicPortfolioResponse {
    success: boolean;
    ownerName: string;
    hideBalances: boolean;
    profitPercentage: number;
    investment?: number;
    currentValue?: number;
    profitLoss?: number;
    portfolio: Array<{
        coinId: string;
        coinName: string;
        coinSymbol: string;
        currentPrice: number;
        priceChange24h: number;
        allocationPercent: number;
        totalReturn: number;
        quantity?: number;
        value?: number;
        unrealizedProfit?: number;
    }>;
    chart: Array<{
        capturedAt: string;
        returnPct: number;
        currentValue?: number;
    }>;
    lastUpdated: string | null;
}

export type FiatCurrency = "USD" | "EUR" | "INR" | "GBP";

export interface Transaction {
    _id: string;
    coinId: string;
    coinName: string;
    coinSymbol: string;
    quantity: number;
    price: number;
    fee?: number;
    originalCurrency?: FiatCurrency;
    originalPrice?: number;
    originalFee?: number;
    fxRateAtTx?: number;
    type: TransactionType;
    timestamp: string;
    createdAt?: string;
    updatedAt?: string;
}

export interface HoldingStat {
    coinId: string;
    coinName: string;
    coinSymbol: string;
    quantity: number;
    totalCost: number;
    avgBuyPrice: number;
    currentPrice: number;
    value: number;
    unrealizedProfit: number;
    realizedProfit: number;
    totalReturn: number;
    allocationPercent: number;
    priceChange24h: number;
}

export type InsightHolding = HoldingStat;

export interface PortfolioInsight {
    largestHolding: InsightHolding | null;
    bestPerformer: InsightHolding | null;
    worstPerformer: InsightHolding | null;
    concentrationScore: number;
    topHoldingDominance: number;
}

export interface PortfolioChartPoint {
    _id?: string;
    investment: number;
    currentValue: number;
    profitLoss: number;
    capturedAt: string;
}

export interface PortfolioStatsResponse {
    success: boolean;
    investment: number;
    currentValue: number;
    profitLoss: number;
    realizedProfit?: number;
    unrealizedProfit?: number;
    profitPercentage: number;
    portfolio: HoldingStat[];
    insights: PortfolioInsight;
    chart: PortfolioChartPoint[];
    lastUpdated: string | null;
    usedStalePrices: boolean;
    staleReason?: string;
    triggeredAlerts?: string[];
}

export interface PortfolioAnalyticsItem {
    coinId: string;
    coinName: string;
    coinSymbol: string;
    totalBought: number;
    totalSold: number;
    totalBuyValue: number;
    totalSellValue: number;
    netQuantity: number;
    avgBuyPrice: number;
    avgSellPrice: number;
    transactionCount: number;
    firstTransaction: string;
    lastTransaction: string;
}

export interface PortfolioPerformanceMetrics {
    sharpeRatio: number;
    maxDrawdown: number;
    volatility: number;
    bestDay: number;
    worstDay: number;
}

export interface PortfolioAnalyticsResponse {
    success: boolean;
    analytics: PortfolioAnalyticsItem[];
    performanceMetrics?: PortfolioPerformanceMetrics;
}

export interface AddTransactionInput {
    coinId: string;
    coinName: string;
    coinSymbol: string;
    quantity: number;
    price: number;
    fee?: number;
    currency?: FiatCurrency;
    type: TransactionType;
    timestamp?: string;
    portfolioId?: string;
}

export interface PortfolioMutationResponse {
    success: boolean;
    transaction?: Transaction;
    id?: string;
    count?: number;
}

export interface TransactionsResponse {
    success: boolean;
    transactions: Transaction[];
    totalCount: number;
    totalPages: number;
    currentPage: number;
}

export interface WatchlistItem {
    _id: string;
    coinId: string;
    coinName: string;
    coinSymbol: string;
    currentPrice: number;
    priceChange24h: number;
    createdAt: string;
}

export interface WatchlistResponse {
    success: boolean;
    items: WatchlistItem[];
    lastUpdated: string | null;
    usedStalePrices: boolean;
    staleReason?: string;
}

export interface PriceAlert {
    _id: string;
    coinId: string;
    coinName: string;
    coinSymbol: string;
    direction: AlertDirection;
    targetPrice: number;
    currentPrice: number;
    isActive: boolean;
    isTriggered: boolean;
    lastTriggeredAt?: string | null;
    createdAt?: string;
}

export interface AlertsResponse {
    success: boolean;
    alerts: PriceAlert[];
    lastUpdated: string | null;
    usedStalePrices: boolean;
    staleReason?: string;
}

export interface AddWatchlistItemInput {
    coinId: string;
    coinName: string;
    coinSymbol: string;
}

export interface AddAlertInput extends AddWatchlistItemInput {
    direction: AlertDirection;
    targetPrice: number;
    isActive?: boolean;
}

export interface CoinDetail {
    id: string;
    symbol: string;
    name: string;
    description: string;
    image: string;
    homepage?: string;
    currentPrice: number;
    priceChange24h: number;
    priceChange7d?: number;
    priceChange30d?: number;
    marketCapRank?: number;
    marketCap?: number;
    totalVolume?: number;
    high24h?: number;
    low24h?: number;
    ath?: number;
    athChangePercentage?: number;
    circulatingSupply?: number;
    maxSupply?: number;
}

export interface FearGreedEntry {
    value: number;
    classification: string;
    timestamp: string;
}

export interface MarketOverviewResponse {
    success: boolean;
    fearGreed: {
        current: FearGreedEntry | null;
        history: FearGreedEntry[];
        stale: boolean;
    };
    movers: {
        gainers: import("./coin.types").TopCoin[];
        losers: import("./coin.types").TopCoin[];
        lastUpdated: string;
        stale: boolean;
    };
}

export interface CoinDetailResponse {
    success: boolean;
    coin: CoinDetail;
    lastUpdated: string;
    stale: boolean;
    staleReason?: string;
}

export interface CoinChartPoint {
    timestamp: number;
    price: number;
}

export interface CoinChartResponse {
    success: boolean;
    prices: CoinChartPoint[];
    lastUpdated: string;
    stale: boolean;
    staleReason?: string;
}

export type SupportedCurrency = "USD" | "EUR" | "INR" | "GBP" | "BTC" | "ETH";

export interface FxRatesResponse {
    success: boolean;
    base: "USD";
    rates: Record<SupportedCurrency, number>;
    lastUpdated: string;
    stale: boolean;
}

export interface AppNotification {
    _id: string;
    type: "PRICE_ALERT" | "SYSTEM";
    title: string;
    message: string;
    coinId?: string;
    coinSymbol?: string;
    isRead: boolean;
    createdAt: string;
}

export interface NotificationsResponse {
    success: boolean;
    notifications: AppNotification[];
    unreadCount: number;
}
