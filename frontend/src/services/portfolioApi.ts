import { createApi } from "@reduxjs/toolkit/query/react";
import { baseQueryWithReauth } from "./baseQuery";
import type { CoinSearchResult, TopCoin } from "../types/coin.types";
import type {
    AddAlertInput,
    AddTransactionInput,
    AddWatchlistItemInput,
    AlertsResponse,
    CoinDetailResponse,
    CoinChartResponse,
    FxRatesResponse,
    MarketOverviewResponse,
    NotificationsResponse,
    PortfolioAccount,
    PortfoliosResponse,
    PortfolioMutationResponse,
    PortfolioStatsResponse,
    PortfolioAnalyticsResponse,
    PriceAlert,
    PublicPortfolioResponse,
    ShareConfig,
    TaxMethod,
    Transaction,
    TransactionsResponse,
    WatchlistResponse,
} from "../types/portfolio.types";

export const portfolioApi = createApi({
    reducerPath: "portfolioApi",
    baseQuery: baseQueryWithReauth, // Automatically handles 401s and token rotation
    tagTypes: ["Portfolio", "Portfolios", "Watchlist", "Alerts", "Market", "Notifications", "Share"],
    endpoints: (builder) => ({
        getPortfolios: builder.query<PortfoliosResponse, void>({
            query: () => "/portfolios",
            providesTags: ["Portfolios"],
        }),
        createPortfolio: builder.mutation<{ success: boolean; portfolio: PortfolioAccount }, { name: string; description?: string }>({
            query: (body) => ({
                url: "/portfolios",
                method: "POST",
                body,
            }),
            invalidatesTags: ["Portfolios"],
        }),
        updatePortfolio: builder.mutation<{ success: boolean; portfolio: PortfolioAccount }, { id: string; name: string; description?: string }>({
            query: ({ id, ...body }) => ({
                url: `/portfolios/${id}`,
                method: "PATCH",
                body,
            }),
            invalidatesTags: ["Portfolios"],
        }),
        deletePortfolio: builder.mutation<{ success: boolean; id: string }, string>({
            query: (id) => ({
                url: `/portfolios/${id}`,
                method: "DELETE",
            }),
            invalidatesTags: ["Portfolios", "Portfolio"],
        }),
        getTransactions: builder.query<TransactionsResponse, { page?: number; limit?: number; search?: string; portfolioId?: string } | void>({
            query: (params) => {
                const page = params?.page ?? 1;
                const limit = params?.limit ?? 10;
                const search = params?.search ?? "";
                const portfolioId = params?.portfolioId ? `&portfolioId=${encodeURIComponent(params.portfolioId)}` : "";
                return `/portfolio/transactions?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}${portfolioId}`;
            },
            providesTags: ["Portfolio"],
        }),
        addTransaction: builder.mutation<PortfolioMutationResponse, AddTransactionInput>({
            query: (transaction) => ({
                url: "/portfolio/transactions",
                method: "POST",
                body: transaction,
            }),
            invalidatesTags: ["Portfolio"],
        }),
        updateTransaction: builder.mutation<PortfolioMutationResponse, { id: string; transaction: AddTransactionInput }>({
            query: ({ id, transaction }) => ({
                url: `/portfolio/transactions/${id}`,
                method: "PATCH",
                body: transaction,
            }),
            invalidatesTags: ["Portfolio"],
        }),
        deleteTransaction: builder.mutation<PortfolioMutationResponse, string>({
            query: (id) => ({
                url: `/portfolio/transactions/${id}`,
                method: "DELETE",
            }),
            invalidatesTags: ["Portfolio"],
        }),
        getPortfolioStats: builder.query<PortfolioStatsResponse, string | void>({
            query: (portfolioId) => portfolioId ? `/portfolio/stats?portfolioId=${encodeURIComponent(portfolioId)}` : "/portfolio/stats",
            providesTags: ["Portfolio", "Alerts"],
        }),
        getPortfolioAnalytics: builder.query<PortfolioAnalyticsResponse, string | void>({
            query: (portfolioId) => portfolioId ? `/portfolio/analytics?portfolioId=${encodeURIComponent(portfolioId)}` : "/portfolio/analytics",
            providesTags: ["Portfolio"],
        }),
        searchCoins: builder.query<CoinSearchResult[], string>({
            query: (searchTerm) => `/portfolio/search?query=${encodeURIComponent(searchTerm)}`,
            transformResponse: (response: { success: boolean; coins: CoinSearchResult[] }) => response.coins,
        }),
        getTopCoins: builder.query<{ success: boolean; coins: TopCoin[]; lastUpdated: string; stale: boolean; staleReason?: string }, void>({
            query: () => "/market/top?limit=100",
            providesTags: ["Market"],
        }),
        getMarketOverview: builder.query<MarketOverviewResponse, void>({
            query: () => "/market/overview",
            providesTags: ["Market"],
        }),
        getCoinDetail: builder.query<CoinDetailResponse, string>({
            query: (coinId) => `/market/coins/${coinId}`,
            providesTags: (_result, _error, coinId) => [{ type: "Market", id: coinId }],
        }),
        getCoinChart: builder.query<CoinChartResponse, { coinId: string; days?: number }>({
            query: ({ coinId, days = 7 }) => `/market/chart/${coinId}?days=${days}`,
            providesTags: (_result, _error, arg) => [{ type: "Market", id: `chart-${arg.coinId}` }],
            transformResponse: (response: any) => {
                return {
                    ...response,
                    prices: response.prices?.map((p: [number, number]) => ({
                        timestamp: p[0],
                        price: p[1]
                    })) ?? []
                };
            }
        }),
        getWatchlist: builder.query<WatchlistResponse, void>({
            query: () => "/watchlist",
            providesTags: ["Watchlist", "Market"],
        }),
        addToWatchlist: builder.mutation<{ success: boolean }, AddWatchlistItemInput>({
            query: (body) => ({
                url: "/watchlist",
                method: "POST",
                body,
            }),
            invalidatesTags: ["Watchlist"],
        }),
        deleteFromWatchlist: builder.mutation<{ success: boolean; coinId: string }, string>({
            query: (coinId) => ({
                url: `/watchlist/${coinId}`,
                method: "DELETE",
            }),
            invalidatesTags: ["Watchlist"],
        }),
        getAlerts: builder.query<AlertsResponse, void>({
            query: () => "/alerts",
            providesTags: ["Alerts"],
        }),
        addAlert: builder.mutation<{ success: boolean; alert: PriceAlert }, AddAlertInput>({
            query: (body) => ({
                url: "/alerts",
                method: "POST",
                body,
            }),
            invalidatesTags: ["Alerts"],
        }),
        updateAlert: builder.mutation<{ success: boolean; alert: PriceAlert }, { id: string; patch: Partial<AddAlertInput> & { isActive?: boolean } }>({
            query: ({ id, patch }) => ({
                url: `/alerts/${id}`,
                method: "PATCH",
                body: patch,
            }),
            invalidatesTags: ["Alerts"],
        }),
        deleteAlert: builder.mutation<{ success: boolean; id: string }, string>({
            query: (id) => ({
                url: `/alerts/${id}`,
                method: "DELETE",
            }),
            invalidatesTags: ["Alerts"],
        }),
        exportTransactions: builder.mutation<string, { portfolioId?: string } | void>({
            query: (arg) => ({
                url: arg?.portfolioId ? `/portfolio/export?portfolioId=${encodeURIComponent(arg.portfolioId)}` : "/portfolio/export",
                method: "GET",
                responseHandler: async (response) => response.text(),
            }),
        }),
        exportTaxReport: builder.mutation<string, { year?: number; method?: TaxMethod; portfolioId?: string }>({
            query: ({ year, method, portfolioId }) => {
                const params = new URLSearchParams();
                if (year) params.set("year", String(year));
                if (method) params.set("method", method);
                if (portfolioId) params.set("portfolioId", portfolioId);
                const qs = params.toString();
                return {
                    url: `/portfolio/tax-report${qs ? `?${qs}` : ""}`,
                    method: "GET",
                    responseHandler: async (response) => response.text(),
                };
            },
        }),
        importTransactions: builder.mutation<{ success: boolean; preview?: Transaction[]; count?: number }, { csv: string; previewOnly?: boolean; portfolioId?: string }>({
            query: (body) => ({
                url: "/portfolio/import",
                method: "POST",
                body,
            }),
            invalidatesTags: ["Portfolio"],
        }),
        getShareConfig: builder.query<{ success: boolean; shareConfig: ShareConfig }, void>({
            query: () => "/users/me/share",
            providesTags: ["Share"],
        }),
        updateShareConfig: builder.mutation<{ success: boolean; shareConfig: ShareConfig }, { enabled?: boolean; hideBalances?: boolean; regenerate?: boolean }>({
            query: (body) => ({
                url: "/users/me/share",
                method: "PATCH",
                body,
            }),
            invalidatesTags: ["Share"],
        }),
        getPublicPortfolio: builder.query<PublicPortfolioResponse, string>({
            query: (shareId) => `/portfolio/public/${encodeURIComponent(shareId)}`,
        }),
        getFxRates: builder.query<FxRatesResponse, void>({
            query: () => "/market/rates",
            providesTags: ["Market"],
        }),
        getNotifications: builder.query<NotificationsResponse, void>({
            query: () => "/notifications",
            providesTags: ["Notifications"],
        }),
        markNotificationRead: builder.mutation<{ success: boolean }, string>({
            query: (id) => ({
                url: `/notifications/${id}/read`,
                method: "PATCH",
            }),
            invalidatesTags: ["Notifications"],
        }),
        markAllNotificationsRead: builder.mutation<{ success: boolean }, void>({
            query: () => ({
                url: "/notifications/read-all",
                method: "PATCH",
            }),
            invalidatesTags: ["Notifications"],
        }),
    }),
});

export const {
    useAddAlertMutation,
    useAddToWatchlistMutation,
    useAddTransactionMutation,
    useCreatePortfolioMutation,
    useDeleteAlertMutation,
    useDeleteFromWatchlistMutation,
    useDeletePortfolioMutation,
    useDeleteTransactionMutation,
    useExportTransactionsMutation,
    useExportTaxReportMutation,
    useGetAlertsQuery,
    useGetCoinDetailQuery,
    useGetCoinChartQuery,
    useGetFxRatesQuery,
    useGetMarketOverviewQuery,
    useGetNotificationsQuery,
    useGetPortfolioStatsQuery,
    useGetPortfolioAnalyticsQuery,
    useGetPortfoliosQuery,
    useGetPublicPortfolioQuery,
    useGetShareConfigQuery,
    useGetTopCoinsQuery,
    useGetTransactionsQuery,
    useGetWatchlistQuery,
    useImportTransactionsMutation,
    useLazySearchCoinsQuery,
    useMarkAllNotificationsReadMutation,
    useMarkNotificationReadMutation,
    useSearchCoinsQuery,
    useUpdateAlertMutation,
    useUpdatePortfolioMutation,
    useUpdateShareConfigMutation,
    useUpdateTransactionMutation,
} = portfolioApi;
