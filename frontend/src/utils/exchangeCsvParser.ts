export type CsvPreset = "cyphersight" | "binance" | "coinbase" | "kraken";

const TICKER_TO_COINGECKO: Record<string, { id: string; name: string }> = {
    BTC: { id: "bitcoin", name: "Bitcoin" },
    XBT: { id: "bitcoin", name: "Bitcoin" },
    ETH: { id: "ethereum", name: "Ethereum" },
    SOL: { id: "solana", name: "Solana" },
    BNB: { id: "binancecoin", name: "BNB" },
    XRP: { id: "ripple", name: "XRP" },
    ADA: { id: "cardano", name: "Cardano" },
    DOGE: { id: "dogecoin", name: "Dogecoin" },
    DOT: { id: "polkadot", name: "Polkadot" },
    LINK: { id: "chainlink", name: "Chainlink" },
    AVAX: { id: "avalanche-2", name: "Avalanche" },
    MATIC: { id: "matic-network", name: "Polygon" },
    POL: { id: "polygon-ecosystem-token", name: "POL" },
    LTC: { id: "litecoin", name: "Litecoin" },
    UNI: { id: "uniswap", name: "Uniswap" },
    USDT: { id: "tether", name: "Tether" },
    USDC: { id: "usd-coin", name: "USD Coin" },
    ARB: { id: "arbitrum", name: "Arbitrum" },
    OP: { id: "optimism", name: "Optimism" },
    SUI: { id: "sui", name: "Sui" },
};

const splitCsvLine = (line: string): string[] => {
    const result: string[] = [];
    let current = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            inQuotes = !inQuotes;
        } else if (ch === "," && !inQuotes) {
            result.push(current.trim());
            current = "";
        } else {
            current += ch;
        }
    }
    result.push(current.trim());
    return result;
};

const stripQuotes = (s: string) => s.replace(/^["']|["']$/g, "").trim();

const cleanNumber = (raw: string): number => {
    const cleaned = stripQuotes(raw).replace(/[^0-9.-]/g, "");
    const num = parseFloat(cleaned);
    return Number.isFinite(num) ? Math.abs(num) : 0;
};

const extractBaseSymbol = (pair: string): string => {
    const upper = stripQuotes(pair).toUpperCase();
    for (const quote of ["USDT", "USDC", "BUSD", "FDUSD", "USD", "EUR", "BTC", "ETH"]) {
        if (upper.endsWith(`/${quote}`) || upper.endsWith(`-${quote}`)) {
            return upper.slice(0, -(quote.length + 1));
        }
        if (upper.length > quote.length && upper.endsWith(quote)) {
            return upper.slice(0, -quote.length);
        }
    }
    return upper.replace(/[^A-Z0-9]/g, "");
};

const resolveCoinMeta = (symbolRaw: string) => {
    const sym = symbolRaw.toUpperCase();
    const mapped = TICKER_TO_COINGECKO[sym];
    return {
        coinId: mapped?.id ?? sym.toLowerCase(),
        coinName: mapped?.name ?? sym,
        coinSymbol: sym.toLowerCase(),
    };
};

export const convertExchangeCsvToNative = (rawCsv: string, preset: CsvPreset): string => {
    if (preset === "cyphersight") return rawCsv;

    const lines = rawCsv.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) return rawCsv;

    const headers = splitCsvLine(lines[0]).map((h) => stripQuotes(h).toLowerCase());
    const colIndex = (candidates: string[]) =>
        headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

    const outputRows: string[] = ["coinId,coinName,coinSymbol,type,quantity,price,fee,timestamp"];

    for (const line of lines.slice(1)) {
        const cols = splitCsvLine(line);
        if (cols.length < 3) continue;

        let symbol = "";
        let type: "BUY" | "SELL" | "" = "";
        let quantity = 0;
        let price = 0;
        let fee = 0;
        let timestamp = "";

        if (preset === "binance") {
            const pairIdx = colIndex(["pair", "market", "symbol"]);
            const sideIdx = colIndex(["type", "side"]);
            const qtyIdx = colIndex(["executed", "amount", "qty", "quantity"]);
            const priceIdx = colIndex(["price", "avg trading price"]);
            const feeIdx = colIndex(["fee"]);
            const dateIdx = colIndex(["date", "time"]);

            symbol = extractBaseSymbol(cols[pairIdx] ?? "");
            const rawSide = stripQuotes(cols[sideIdx] ?? "").toUpperCase();
            type = rawSide.includes("SELL") ? "SELL" : rawSide.includes("BUY") ? "BUY" : "";
            quantity = cleanNumber(cols[qtyIdx] ?? "");
            price = cleanNumber(cols[priceIdx] ?? "");
            fee = cleanNumber(cols[feeIdx] ?? "");
            timestamp = stripQuotes(cols[dateIdx] ?? "");
        } else if (preset === "coinbase") {
            const assetIdx = colIndex(["asset"]);
            const typeIdx = colIndex(["transaction type", "type"]);
            const qtyIdx = colIndex(["quantity transacted", "quantity"]);
            const priceIdx = colIndex(["spot price", "price"]);
            const feeIdx = colIndex(["fees", "fee"]);
            const dateIdx = colIndex(["timestamp", "date"]);

            symbol = stripQuotes(cols[assetIdx] ?? "").toUpperCase();
            const rawType = stripQuotes(cols[typeIdx] ?? "").toUpperCase();
            type = rawType.includes("SELL") ? "SELL" : rawType.includes("BUY") || rawType.includes("RECEIVE") ? "BUY" : "";
            quantity = cleanNumber(cols[qtyIdx] ?? "");
            price = cleanNumber(cols[priceIdx] ?? "");
            fee = cleanNumber(cols[feeIdx] ?? "");
            timestamp = stripQuotes(cols[dateIdx] ?? "");
        } else if (preset === "kraken") {
            const pairIdx = colIndex(["pair", "asset"]);
            const typeIdx = colIndex(["type"]);
            const qtyIdx = colIndex(["vol", "amount", "quantity"]);
            const priceIdx = colIndex(["price"]);
            const feeIdx = colIndex(["fee"]);
            const dateIdx = colIndex(["time", "date"]);

            symbol = extractBaseSymbol(cols[pairIdx] ?? "");
            const rawType = stripQuotes(cols[typeIdx] ?? "").toUpperCase();
            type = rawType.includes("SELL") ? "SELL" : rawType.includes("BUY") ? "BUY" : "";
            quantity = cleanNumber(cols[qtyIdx] ?? "");
            price = cleanNumber(cols[priceIdx] ?? "");
            fee = cleanNumber(cols[feeIdx] ?? "");
            timestamp = stripQuotes(cols[dateIdx] ?? "");
        }

        if (!symbol || !type || quantity <= 0 || price <= 0) continue;

        const meta = resolveCoinMeta(symbol);
        const isoDate = timestamp ? new Date(timestamp).toISOString() : new Date().toISOString();
        outputRows.push(`${meta.coinId},${meta.coinName},${meta.coinSymbol},${type},${quantity},${price},${fee},${isoDate}`);
    }

    if (outputRows.length === 1) {
        throw new Error(`No valid ${preset} trade rows detected. Check the selected format preset.`);
    }

    return outputRows.join("\n");
};
