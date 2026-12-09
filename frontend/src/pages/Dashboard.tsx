import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { RotateCcw, Plus, Share2 } from "lucide-react";
import useDebounce from "../hooks/useDebounce";
import { useGetCurrentUserQuery, useLogoutMutation } from "../services/authApi";
import type { RootState } from "../app/store";
import {
    openAddModal,
    openDeleteModal,
    setSelectedTransaction,
} from "../features/portfolio/portfolioSlice";
import { logout as logoutAction } from "../features/auth/authSlice";
import type { Transaction } from "../types/portfolio.types";
import { usePortfolioData } from "../hooks/usePortfolioData";
import Navbar, { type DashboardTab } from "../components/Navbar";
import PortfolioStats from "../components/PortfolioStats";
import HoldingsTable from "../components/HoldingsTable";
import TransactionsTable from "../components/TransactionsTable";
import TopCoinsList from "../components/TopCoinsList";
import AddHoldingModal from "../components/AddHoldingModal";
import DeleteConfirmModal from "../components/DeleteConfirmModal";
import PortfolioCharts from "../components/PortfolioCharts";
import PortfolioAnalytics from "../components/PortfolioAnalytics";
import MarketSentimentCard from "../components/MarketSentimentCard";
import PortfolioSwitcher from "../components/PortfolioSwitcher";
import PortfolioToolsPanel from "../components/PortfolioToolsPanel";
import SharePortfolioCard from "../components/SharePortfolioCard";
import MarketStaleBanner from "../components/MarketStaleBanner";
import WatchlistPanel from "../components/WatchlistPanel";
import AlertsPanel from "../components/AlertsPanel";
import CoinDetailDrawer from "../components/CoinDetailDrawer";
import ImportExportPanel from "../components/ImportExportPanel";
import { Skeleton } from "../components/common/Skeleton";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";

const VALID_TABS: DashboardTab[] = ["overview", "markets", "activity", "analytics"];

const TAB_TITLES: Record<DashboardTab, string> = {
    overview: "Portfolio Overview",
    markets: "Markets & Watchlist",
    activity: "Activity & Tax",
    analytics: "Analytics & Planning",
};

const Dashboard = () => {
  const { data, isLoading, error } = useGetCurrentUserQuery();
  const [logoutMutation, { isLoading: isLoggingOut }] = useLogoutMutation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedCoinId, setSelectedCoinId] = useState<string | null>(() => searchParams.get("coin"));
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [isShareOpen, setIsShareOpen] = useState(false);
  const debouncedSearch = useDebounce(search, 300);

  const rawTab = searchParams.get("tab") as DashboardTab | null;
  const activeTab: DashboardTab = rawTab && VALID_TABS.includes(rawTab) ? rawTab : "overview";

  useEffect(() => {
    const coinParam = searchParams.get("coin");
    if (coinParam) {
      setSelectedCoinId(coinParam);
      const next = new URLSearchParams(searchParams);
      next.delete("coin");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    const onSelectCoinEvent = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail) {
        setSelectedCoinId(customEvent.detail);
      }
    };
    window.addEventListener("cyphersight:select-coin", onSelectCoinEvent);
    return () => window.removeEventListener("cyphersight:select-coin", onSelectCoinEvent);
  }, []);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  const { isAddModalOpen, isDeleteModalOpen, activePortfolioId } = useSelector((state: RootState) => state.portfolio);
  const {
    transactionsData,
    statsData,
    transactionsLoading,
    statsLoading,
    refetchPortfolio,
    pollingInterval,
  } = usePortfolioData({ page, limit: 10, search: debouncedSearch });

  useEffect(() => {
    if (error && "status" in error && error.status === 401) {
      dispatch(logoutAction());
      navigate("/");
    }
  }, [error, navigate, dispatch]);

  const handleLogout = async () => {
    try {
      await logoutMutation().unwrap();
    } finally {
      dispatch(logoutAction());
      navigate("/");
    }
  };

  const handleDelete = (transaction: Transaction) => {
    dispatch(setSelectedTransaction(transaction));
    dispatch(openDeleteModal());
  };

  const handleEdit = (transaction: Transaction) => {
    dispatch(setSelectedTransaction(transaction));
    dispatch(openAddModal());
  };

  const handleResetLayout = () => {
    for (const key of [
      "stats_overview_layout",
      "charts_layout",
      "portfolio_metrics_layout",
    ]) {
      localStorage.removeItem(key);
    }
    window.dispatchEvent(new CustomEvent("cyphersight:reset-layout"));
    toast.success("Dashboard layout restored to default");
  };

  if (error && !("status" in error && error.status === 401)) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4 bg-surface-primary">
        <Card elevation="raised" className="w-full max-w-sm text-center p-8">
          <h3 className="text-lg font-semibold text-text-primary">Something went wrong</h3>
          <p className="mt-3 text-sm text-text-secondary">We couldn&apos;t load your data. Please try again later.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-primary">
      <Navbar
        email={data?.user.email}
        handleLogout={handleLogout}
        isLoggingOut={isLoggingOut}
        onSelectCoin={setSelectedCoinId}
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {/* Compact Workspace Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-border-primary">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-text-primary tracking-tight">
                {TAB_TITLES[activeTab]}
              </h1>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-sm bg-surface-secondary border border-border-primary text-text-tertiary">
                {(pollingInterval / 1000).toFixed(0)}s live
              </span>
            </div>
            <p className="text-xs text-text-tertiary mt-1 flex items-center gap-1.5">
              Signed in as{" "}
              {isLoading ? (
                <Skeleton className="w-24 h-3 inline-block" />
              ) : (
                <span className="text-text-secondary font-medium">{data?.user.name}</span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="primary"
              size="md"
              onClick={() => dispatch(openAddModal())}
            >
              <Plus size={14} className="mr-1.5 inline" />
              Add transaction
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => setIsShareOpen(true)}
            >
              <Share2 size={14} className="mr-1.5 inline" />
              Share
            </Button>
            {activeTab === "overview" && (
              <Button
                variant="secondary"
                size="md"
                onClick={handleResetLayout}
                title="Reset drag-and-drop widget positions"
              >
                <RotateCcw size={14} className="mr-1.5 inline" />
                Reset layout
              </Button>
            )}
          </div>
        </div>

        {/* Wallet Switcher (scoped to portfolio views) */}
        {activeTab !== "markets" && (
          <div className="mt-5 mb-5">
            <PortfolioSwitcher />
          </div>
        )}

        <MarketStaleBanner
          lastUpdated={statsData?.lastUpdated}
          staleReason={statsData?.usedStalePrices ? statsData?.staleReason : undefined}
          onRefresh={refetchPortfolio}
        />

        {/* TAB 1: OVERVIEW */}
        {activeTab === "overview" && (
          <div className="space-y-6 mt-4">
            <PortfolioStats statsData={statsData} isLoading={statsLoading} variant="overview" />
            <PortfolioCharts statsData={statsData} isLoading={statsLoading} />
            <HoldingsTable statsData={statsData} onSelectCoin={setSelectedCoinId} isLoading={statsLoading} />
          </div>
        )}

        {/* TAB 2: MARKETS & WATCHLIST */}
        {activeTab === "markets" && (
          <div className="space-y-6 mt-4">
            <MarketSentimentCard onSelectCoin={setSelectedCoinId} />
            <TopCoinsList onSelectCoin={setSelectedCoinId} />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              <WatchlistPanel onSelectCoin={setSelectedCoinId} />
              <AlertsPanel />
            </div>
          </div>
        )}

        {/* TAB 3: ACTIVITY & TAX */}
        {activeTab === "activity" && (
          <div className="space-y-6 mt-4">
            <TransactionsTable
              transactions={transactionsData?.transactions || []}
              handleEdit={handleEdit}
              handleDelete={handleDelete}
              currentPage={transactionsData?.currentPage ?? 1}
              totalPages={transactionsData?.totalPages ?? 1}
              totalCount={transactionsData?.totalCount ?? 0}
              onPageChange={setPage}
              searchQuery={search}
              onSearchChange={setSearch}
              isLoading={transactionsLoading}
            />
            <ImportExportPanel />
          </div>
        )}

        {/* TAB 4: ANALYTICS & PLANNING */}
        {activeTab === "analytics" && (
          <div className="space-y-6 mt-5">
            <PortfolioStats statsData={statsData} isLoading={statsLoading} variant="insights" />
            <PortfolioAnalytics />
            <PortfolioToolsPanel statsData={statsData} activePortfolioId={activePortfolioId} />
          </div>
        )}
      </main>

      {isAddModalOpen && <AddHoldingModal />}
      {isDeleteModalOpen && <DeleteConfirmModal />}
      {isShareOpen && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center px-4 bg-surface-primary/80"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsShareOpen(false);
          }}
        >
          <div className="w-full max-w-lg relative">
            <SharePortfolioCard />
            <button
              type="button"
              onClick={() => setIsShareOpen(false)}
              className="mt-2 w-full py-2 text-xs text-text-secondary hover:text-text-primary bg-surface-secondary border border-border-primary rounded-sm"
            >
              Close
            </button>
          </div>
        </div>
      )}
      <CoinDetailDrawer coinId={selectedCoinId} onClose={() => setSelectedCoinId(null)} />
    </div>
  );
};

export default Dashboard;
