import { useLocation, useNavigate } from "react-router-dom";
import { User, LayoutDashboard, Activity, Sun, Moon, Eye, EyeOff, Search } from "lucide-react";
import { useTheme } from "../context/ThemeContext";
import { usePrivacy } from "../context/PrivacyContext";
import { useCurrency, SUPPORTED_CURRENCIES, CURRENCY_META } from "../context/CurrencyContext";
import type { SupportedCurrency } from "../types/portfolio.types";
import NotificationBell from "./NotificationBell";

interface NavbarProps {
    email?: string;
    handleLogout: () => void;
    isLoggingOut: boolean;
    onSelectCoin?: (coinId: string) => void;
}

const Navbar = ({ email, handleLogout, isLoggingOut, onSelectCoin }: NavbarProps) => {
    const navigate = useNavigate();
    const location = useLocation();
    const isOnDashboard = location.pathname === "/dashboard";
    const { theme, toggleTheme } = useTheme();
    const { isPrivacyMode, togglePrivacy } = usePrivacy();
    const { currency, setCurrency } = useCurrency();

    const openCommandPalette = () => {
        window.dispatchEvent(new CustomEvent("cyphersight:open-command-palette"));
    };

    return (
        <nav className="sticky top-0 z-50 bg-surface-primary/95 border-b border-border-primary ">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex justify-between items-center h-16">
                    {/* Logo */}
                    <button
                        onClick={() => navigate("/")}
                        className="flex items-center gap-2.5 transition-opacity hover:opacity-80"
                    >
                        <div className="w-7 h-7 rounded-md bg-accent-subtle border border-accent/20 flex items-center justify-center flex-shrink-0">
                            <Activity className="text-accent" size={16} />
                        </div>
                        <span className="text-lg font-semibold text-text-primary tracking-tight">
                            CypherSight
                        </span>
                    </button>

                    {/* Right side */}
                    <div className="flex items-center gap-2 sm:gap-4">
                        {/* Command Palette Trigger */}
                        <button
                            type="button"
                            onClick={openCommandPalette}
                            title="Command Palette (Ctrl+K)"
                            className="hidden md:flex items-center gap-2 px-2.5 py-1.5 bg-surface-secondary border border-border-primary hover:border-border-secondary rounded-sm text-xs text-text-tertiary hover:text-text-primary transition-colors"
                        >
                            <Search size={13} />
                            <span>Quick jump</span>
                            <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-surface-primary border border-border-primary rounded-sm text-text-tertiary">
                                Ctrl K
                            </kbd>
                        </button>

                        {/* Email */}
                        <span className="hidden lg:block text-xs text-text-secondary">
                            {email}
                        </span>

                        <div className="hidden lg:block w-px h-5 bg-border-primary" />

                        {/* Currency Switcher */}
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

                        {/* Privacy Mode Toggle */}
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
                            {isPrivacyMode ? <EyeOff size={18} strokeWidth={1.5} /> : <Eye size={18} strokeWidth={1.5} />}
                        </button>

                        {/* In-App Notifications */}
                        <NotificationBell onSelectCoin={onSelectCoin} />

                        {/* Theme Toggle */}
                        <button
                            onClick={toggleTheme}
                            title="Toggle theme"
                            className="p-2 rounded-sm text-text-secondary hover:text-text-primary hover:bg-surface-tertiary transition-colors"
                        >
                            {theme === 'dark' ? <Sun size={18} strokeWidth={1.5} /> : <Moon size={18} strokeWidth={1.5} />}
                        </button>

                        {/* Dashboard button (hidden when already on dashboard) */}
                        {!isOnDashboard && (
                            <button
                                onClick={() => navigate("/dashboard")}
                                title="View dashboard"
                                className="p-2 rounded-sm text-text-secondary hover:text-text-primary hover:bg-surface-tertiary transition-colors"
                            >
                                <LayoutDashboard size={18} strokeWidth={1.5} />
                            </button>
                        )}

                        {/* Profile button */}
                        <button
                            onClick={() => navigate("/profile")}
                            title="View profile"
                            className="p-2 rounded-sm text-text-secondary hover:text-text-primary hover:bg-surface-tertiary transition-colors"
                        >
                            <User size={18} strokeWidth={1.5} />
                        </button>

                        {/* Logout */}
                        <button
                            onClick={handleLogout}
                            disabled={isLoggingOut}
                            className="text-sm font-medium text-text-secondary hover:text-negative transition-colors disabled:opacity-50 disabled:cursor-not-allowed ml-1"
                        >
                            {isLoggingOut ? "Signing out..." : "Sign out"}
                        </button>
                    </div>
                </div>
            </div>
        </nav>
    );
};

export default Navbar;
