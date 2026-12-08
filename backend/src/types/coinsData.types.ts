export interface CoinSearchResult {
    id: string; // "bitcoin"
    name: string; // "Bitcoin"
    symbol: string; // "btc"
    thumb: string; // icon URL
};

export interface CoinSearchResponse {
    coins: CoinSearchResult[];
};

export interface CoinPriceData {
    usd: number;
    usd_24h_change: number;
}

export interface CoinPriceResponse {
    [coinId: string]: CoinPriceData;
}

export interface MarketCoin {
    id: string;
    name: string;
    symbol: string;
    image: string;
    current_price: number;
    market_cap: number;
    market_cap_rank: number;
    total_volume?: number;
    price_change_percentage_24h: number;
    price_change_percentage_1h_in_currency?: number;
    price_change_percentage_24h_in_currency?: number;
    price_change_percentage_7d_in_currency?: number;
    sparkline_in_7d?: {
        price: number[];
    };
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

export interface CachedResponse<T> {
    data: T;
    lastUpdated: string;
    stale: boolean;
    staleReason?: string;
}
