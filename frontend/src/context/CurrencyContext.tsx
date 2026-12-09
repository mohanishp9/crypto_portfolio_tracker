import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useGetFxRatesQuery } from "../services/portfolioApi";
import type { FiatCurrency, SupportedCurrency } from "../types/portfolio.types";

export const FIAT_CURRENCIES: FiatCurrency[] = ["USD", "EUR", "INR", "GBP"];

export const CURRENCY_META: Record<
    SupportedCurrency,
    { symbol: string; label: string; locale: string; isCrypto: boolean }
> = {
    USD: { symbol: "$", label: "USD", locale: "en-US", isCrypto: false },
    EUR: { symbol: "€", label: "EUR", locale: "en-US", isCrypto: false },
    INR: { symbol: "₹", label: "INR", locale: "en-IN", isCrypto: false },
    GBP: { symbol: "£", label: "GBP", locale: "en-GB", isCrypto: false },
    BTC: { symbol: "₿", label: "BTC", locale: "en-US", isCrypto: true },
    ETH: { symbol: "Ξ", label: "ETH", locale: "en-US", isCrypto: true },
};

export const SUPPORTED_CURRENCIES: SupportedCurrency[] = ["USD", "EUR", "INR", "GBP", "BTC", "ETH"];

interface FormatMoneyOptions {
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
    signed?: boolean;
    compact?: boolean;
}

interface CurrencyContextType {
    currency: SupportedCurrency;
    activeFiatCurrency: FiatCurrency;
    setCurrency: (currency: SupportedCurrency) => void;
    currencySymbol: string;
    rates: Record<SupportedCurrency, number>;
    convertUsd: (usdAmount: number) => number;
    fromUsd: (usdAmount: number, targetCurrency?: FiatCurrency) => number;
    toUsd: (localAmount: number, sourceCurrency?: FiatCurrency) => number;
    formatMoney: (usdAmount: number, options?: FormatMoneyOptions) => string;
    formatFiat: (nativeAmount: number, fiatCode: FiatCurrency, options?: FormatMoneyOptions) => string;
}

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined);

const STORAGE_KEY = "cyphersight_currency";

const DEFAULT_RATES: Record<SupportedCurrency, number> = {
    USD: 1,
    EUR: 0.92,
    INR: 84.5,
    GBP: 0.79,
    BTC: 0,
    ETH: 0,
};

export const CurrencyProvider = ({ children }: { children: ReactNode }) => {
    const [currency, setCurrencyState] = useState<SupportedCurrency>(() => {
        try {
            const saved = localStorage.getItem(STORAGE_KEY) as SupportedCurrency | null;
            return saved && SUPPORTED_CURRENCIES.includes(saved) ? saved : "USD";
        } catch {
            return "USD";
        }
    });

    const { data: fxData } = useGetFxRatesQuery(undefined, {
        pollingInterval: 300_000,
    });

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, currency);
        } catch {
            // Ignore storage errors
        }
    }, [currency]);

    const setCurrency = useCallback((next: SupportedCurrency) => {
        setCurrencyState(next);
    }, []);

    const rates = useMemo(() => fxData?.rates ?? DEFAULT_RATES, [fxData]);

    // If user selected BTC/ETH and rate isn't populated yet, fall back safely to USD
    const effectiveCurrency: SupportedCurrency = useMemo(() => {
        if ((currency === "BTC" || currency === "ETH") && !(rates[currency] > 0)) {
            return "USD";
        }
        return currency;
    }, [currency, rates]);

    // Input fields (transactions, simulators, alerts) use active fiat currency, falling back to USD when viewing in BTC/ETH
    const activeFiatCurrency: FiatCurrency = useMemo(() => {
        return FIAT_CURRENCIES.includes(currency as FiatCurrency) ? (currency as FiatCurrency) : "USD";
    }, [currency]);

    const convertUsd = useCallback(
        (usdAmount: number) => {
            const safeAmount = Number.isFinite(usdAmount) ? usdAmount : 0;
            const rate = rates[effectiveCurrency] || 1;
            return safeAmount * rate;
        },
        [effectiveCurrency, rates]
    );

    const fromUsd = useCallback(
        (usdAmount: number, targetCurrency: FiatCurrency = activeFiatCurrency) => {
            const safeAmount = Number.isFinite(usdAmount) ? usdAmount : 0;
            const rate = rates[targetCurrency] > 0 ? rates[targetCurrency] : 1;
            return safeAmount * rate;
        },
        [activeFiatCurrency, rates]
    );

    const toUsd = useCallback(
        (localAmount: number, sourceCurrency: FiatCurrency = activeFiatCurrency) => {
            const safeAmount = Number.isFinite(localAmount) ? localAmount : 0;
            const rate = rates[sourceCurrency] > 0 ? rates[sourceCurrency] : 1;
            return safeAmount / rate;
        },
        [activeFiatCurrency, rates]
    );

    const formatFiat = useCallback(
        (nativeAmount: number, fiatCode: FiatCurrency, options?: FormatMoneyOptions) => {
            const meta = CURRENCY_META[fiatCode];
            const safeAmount = Number.isFinite(nativeAmount) ? nativeAmount : 0;
            const absVal = Math.abs(safeAmount);
            const sign = options?.signed ? (safeAmount >= 0 ? "+" : "-") : safeAmount < 0 ? "-" : "";

            let minDigits = options?.minimumFractionDigits ?? 2;
            let maxDigits = options?.maximumFractionDigits ?? (absVal > 0 && absVal < 1 ? 6 : 2);
            if (maxDigits < minDigits) maxDigits = minDigits;

            const formattedNumber = absVal.toLocaleString(meta.locale, {
                minimumFractionDigits: minDigits,
                maximumFractionDigits: maxDigits,
            });
            return `${sign}${meta.symbol}${formattedNumber}`;
        },
        []
    );

    const formatMoney = useCallback(
        (usdAmount: number, options?: FormatMoneyOptions) => {
            const meta = CURRENCY_META[effectiveCurrency];
            const converted = convertUsd(usdAmount);
            const absVal = Math.abs(converted);
            const sign = options?.signed ? (converted >= 0 ? "+" : "-") : converted < 0 ? "-" : "";

            if (options?.compact && !meta.isCrypto) {
                if (absVal >= 1e12) return `${sign}${meta.symbol}${(absVal / 1e12).toFixed(2)}T`;
                if (absVal >= 1e9) return `${sign}${meta.symbol}${(absVal / 1e9).toFixed(2)}B`;
                if (absVal >= 1e6) return `${sign}${meta.symbol}${(absVal / 1e6).toFixed(2)}M`;
            }

            let minDigits = options?.minimumFractionDigits;
            let maxDigits = options?.maximumFractionDigits;

            if (meta.isCrypto) {
                minDigits = minDigits ?? (effectiveCurrency === "BTC" ? 4 : 3);
                maxDigits = maxDigits ?? (absVal < 0.01 ? 8 : 6);
            } else {
                minDigits = minDigits ?? 2;
                maxDigits = maxDigits ?? (absVal > 0 && absVal < 1 ? 6 : 2);
            }

            if (maxDigits < minDigits) {
                maxDigits = minDigits;
            }

            const formattedNumber = absVal.toLocaleString(meta.locale, {
                minimumFractionDigits: minDigits,
                maximumFractionDigits: maxDigits,
            });

            return `${sign}${meta.symbol}${formattedNumber}`;
        },
        [convertUsd, effectiveCurrency]
    );

    return (
        <CurrencyContext.Provider
            value={{
                currency,
                activeFiatCurrency,
                setCurrency,
                currencySymbol: CURRENCY_META[effectiveCurrency].symbol,
                rates,
                convertUsd,
                fromUsd,
                toUsd,
                formatMoney,
                formatFiat,
            }}
        >
            {children}
        </CurrencyContext.Provider>
    );
};

export const useCurrency = () => {
    const context = useContext(CurrencyContext);
    if (!context) {
        throw new Error("useCurrency must be used within a CurrencyProvider");
    }
    return context;
};
