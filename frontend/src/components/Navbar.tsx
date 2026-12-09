import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { User, Activity, Sun, Moon, Eye, EyeOff, Search } from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import { usePrivacy } from "../context/PrivacyContext";
import { useCurrency, SUPPORTED_CURRENCIES, CURRENCY_META } from "../context/CurrencyContext";
import type { SupportedCurrency } from "../types/portfolio.types";
import NotificationBell from "./NotificationBell";

export type DashboardTab = "overview" | "markets" | "activity" | "analytics";

const WORKSPACE_TABS: Array<{ id: DashboardTab; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "markets", label: "Markets" },
    { id: "activity", label: "Activity" },
    { id: "analytics", label: "Analytics" },
];

interface NavbarProps {
    email?: string;
    handleLogout: () => void;
    isLoggingOut: boolean;
    onSelectCoin?: (coinId: string) => void;
}

const Navbar = ({ handleLogout, isLoggingOut, onSelectCoin }: NavbarProps) => {
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const { theme, toggleTheme } = useTheme();
    const { isPrivacyMode, togglePrivacy } = usePrivacy();
    const { currency, setCurrency } = useCurrency();

    const isOnDashboard = location.pathname === "/dashboard";
    const rawTab = searchParams.get("tab") as DashboardTab | null;
    const activeTab: DashboardTab =
        rawTab && WORKSPACE_TABS.some((t) => t.id === rawTab) ? rawTab : "overview";

    const openCommandPalette = () => {
        window.dispatchEvent(new CustomEvent("cyphersight:open-command-palette"));
    };

    const goToTab = (tab: DashboardTab) => {
        navigate(tab === "overview" ? "/dashboard" : `/dashboard?tab=${tab}`);
    };

    return (
        <nav className="sticky top-0 z-50 bg-surface-primary/95 border-b border-border-primary">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex justify-between items-center h-16 gap-4">
                    {/* Logo + Desktop Workspace Tabs */}
                    <div className="flex items-center gap-6">
                        <button
                            onClick={() => navigate("/")}
                            className="flex items-center gap-2.5 transition-opacity hover:opacity-80 shrink-0"
                        >
                            <div className="w-7 h-7 rounded-md bg-accent-subtle border border-accent/20 flex items-center justify-center flex-shrink-0">
                                <Activity className="text-accent" size={16} />
                            </div>
                            <span className="text-lg font-semibold text-text-primary tracking-tight">
                                CypherSight
                            </span>
                        </button>

                        <div className="hidden md:flex items-center gap-1">
                            {WORKSPACE_TABS.map((tab) => {
                                const active = isOnDashboard && activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => goToTab(tab.id)}
                                        className={`px-3 py-1.5 rounded-sm text-xs font-medium transition-colors ${
                                            active
                                                ? "bg-accent-subtle text-accent font-semibold"
                                                : "text-text-secondary hover:text-text-primary hover:bg-surface-tertiary"
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Right side utilities */}
                    <div className="flex items-center gap-1.5 sm:gap-2.5">
                        <button
                            type="button"
                            onClick={openCommandPalette}
                            title="Command Palette (Ctrl+K)"
                            className="hidden lg:flex items-center gap-2 px-2.5 py-1.5 bg-surface-secondary border border-border-primary hover:border-border-secondary rounded-sm text-xs text-text-tertiary hover:text-text-primary transition-colors"
                        >
                            <Search size={13} />
                            <span>Search</span>
                            <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-surface-primary border border-border-primary rounded-sm text-text-tertiary">
                                Ctrl K
                            </kbd>
                        </button>

                        <select
                            aria-label="Display Currency"
                            title="Display Currency"
                            value={currency}
                            onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
                            className="px-2 py-1.5 bg-surface-secondary border border-border-primary hover:border-border-secondary rounded-sm text-xs font-mono text-text-primary focus:outline-none focus:border-accent transition-colors cursor-pointer"
                        >
                            {SUPPORTED_CURRENCIES.map((code) => (
                                <option key={code} value={code}>
                                    {CURRENCY_META[code].symbol} {code}
                                </option>
                            ))}
                        </select>

                        <button
                            type="button"
                            onClick={togglePrivacy}
                            title={isPrivacyMode ? "Show balances (H)" : "Hide balances (H)"}
                            aria-label={isPrivacyMode ? "Show balances" : "Hide balances"}
                            className={`p-2 rounded-sm transition-colors ${
                                isPrivacyMode
                                    ? "text-accent bg-accent-subtle border border-accent/20"
                                    : "text-text-secondary hover:text-text-primary hover:bg-surface-tertiary"
                            }`}
                        >
                            {isPrivacyMode ? <EyeOff size={17} strokeWidth={1.5} /> : <Eye size={17} strokeWidth={1.5} />}
                        </button>

                        <NotificationBell onSelectCoin={onSelectCoin} />

                        <button
                            onClick={toggleTheme}
                            title="Toggle theme"
                            className="p-2 rounded-sm text-text-secondary hover:text-text-primary hover:bg-surface-tertiary transition-colors"
                        >
                            {theme === "dark" ? <Sun size={17} strokeWidth={1.5} /> : <Moon size={17} strokeWidth={1.5} />}
                        </button>

                        <button
                            onClick={() => navigate("/profile")}
                            title="Profile & Settings"
                            className={`p-2 rounded-sm transition-colors ${
                                location.pathname === "/profile"
                                    ? "text-accent bg-accent-subtle"
                                    : "text-text-secondary hover:text-text-primary hover:bg-surface-tertiary"
                            }`}
                        >
                            <User size={17} strokeWidth={1.5} />
                        </button>

                        <button
                            onClick={handleLogout}
                            disabled={isLoggingOut}
                            className="text-xs sm:text-sm font-medium text-text-secondary hover:text-negative transition-colors disabled:opacity-50 disabled:cursor-not-allowed ml-1"
                        >
                            {isLoggingOut ? "Signing out..." : "Sign out"}
                        </button>
                    </div>
                </div>

                {/* Mobile Workspace Tabs */}
                <div className="flex md:hidden items-center gap-1 pb-2.5 overflow-x-auto scrollbar-none">
                    {WORKSPACE_TABS.map((tab) => {
                        const active = isOnDashboard && activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => goToTab(tab.id)}
                                className={`px-3 py-1.5 rounded-sm text-xs font-medium whitespace-nowrap transition-colors ${
                                    active
                                        ? "bg-accent text-white font-semibold"
                                        : "bg-surface-secondary text-text-secondary border border-border-primary"
                                }`}
                            >
                                {tab.label}
                            </button>
                        );
                    })}
                </div>
            </div>
        </nav>
    );
};

export default Navbar;
