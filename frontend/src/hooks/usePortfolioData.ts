import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import type { RootState } from "../app/store";
import { useGetTransactionsQuery, useGetPortfolioStatsQuery } from "../services/portfolioApi";

export const usePortfolioData = (params?: { page?: number; limit?: number; search?: string }) => {
    const activePortfolioId = useSelector((state: RootState) => state.portfolio.activePortfolioId);
    const getPollingInterval = () => (document.visibilityState === "visible" ? 90_000 : 5 * 60_000);
    const [pollingInterval, setPollingInterval] = useState<number>(getPollingInterval);

    useEffect(() => {
        const handleVisibilityChange = () => {
            setPollingInterval(getPollingInterval());
        };

        document.addEventListener("visibilitychange", handleVisibilityChange);
        return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
    }, []);

    const {
        data: transactionsData,
        isLoading: transactionsLoading,
        error: transactionsError,
        refetch: refetchTransactions,
    } = useGetTransactionsQuery(
        { ...params, portfolioId: activePortfolioId },
        { pollingInterval }
    );

    const {
        data: statsData,
        isLoading: statsLoading,
        error: statsError,
        refetch: refetchStats,
    } = useGetPortfolioStatsQuery(activePortfolioId, {
        pollingInterval,
    });

    return {
        transactionsData,
        statsData,
        transactionsLoading,
        statsLoading,
        transactionsError,
        statsError,
        refetchPortfolio: () => {
            refetchTransactions();
            refetchStats();
        },
        pollingInterval,
    };
};
