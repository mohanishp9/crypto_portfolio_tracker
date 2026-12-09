import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import {
    Search,
    Plus,
    Eye,
    EyeOff,
    Sun,
    Moon,
    LayoutDashboard,
    User,
    Home,
    Coins,
    CornerDownLeft,
} from "lucide-react";
import type { RootState } from "../app/store";
import { openAddModal } from "../features/portfolio/portfolioSlice";
import { useTheme } from "../context/ThemeContext";
import { usePrivacy } from "../context/PrivacyContext";
import { useCurrency, SUPPORTED_CURRENCIES, CURRENCY_META } from "../context/CurrencyContext";
import { useGetTopCoinsQuery, useSearchCoinsQuery } from "../services/portfolioApi";
import useDebounce from "../hooks/useDebounce";

interface PaletteItem {
    id: string;
    group: "Actions" | "Currencies" | "Coins" | "Navigation";
    label: string;
    hint?: string;
    icon: React.ReactNode;
    onSelect: () => void;
}

const CommandPalette = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [selectedIndex, setSelectedIndex] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);

    const navigate = useNavigate();
    const location = useLocation();
    const dispatch = useDispatch();
    const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);

    const { theme, toggleTheme } = useTheme();
    const { isPrivacyMode, togglePrivacy } = usePrivacy();
    const { currency, setCurrency } = useCurrency();

    // Reuse cached top coins first before hitting search endpoint
    const { data: topCoinsData } = useGetTopCoinsQuery(undefined, { skip: !isOpen });
    const trimmedQuery = query.trim();
    const debouncedQuery = useDebounce(trimmedQuery, 350);

    const localCoinMatches = useMemo(() => {
        const coins = topCoinsData?.coins ?? [];
        if (!trimmedQuery) return coins.slice(0, 5);
        const q = trimmedQuery.toLowerCase();
        return coins
            .filter((c) => c.name.toLowerCase().includes(q) || c.symbol.toLowerCase().includes(q))
            .slice(0, 6);
    }, [topCoinsData, trimmedQuery]);

    const { data: remoteCoins } = useSearchCoinsQuery(debouncedQuery, {
        skip: !isOpen || !isAuthenticated || debouncedQuery.length < 2 || localCoinMatches.length >= 5,
    });

    const openPalette = useCallback(() => {
        setQuery("");
        setSelectedIndex(0);
        setIsOpen(true);
    }, []);

    const closePalette = useCallback(() => {
        setIsOpen(false);
    }, []);

    // Global open/close triggers
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                setIsOpen((prev) => {
                    if (!prev) {
                        setQuery("");
                        setSelectedIndex(0);
                    }
                    return !prev;
                });
            } else if (e.key === "Escape" && isOpen) {
                closePalette();
            }
        };

        window.addEventListener("keydown", onKeyDown);
        window.addEventListener("cyphersight:open-command-palette", openPalette);
        return () => {
            window.removeEventListener("keydown", onKeyDown);
            window.removeEventListener("cyphersight:open-command-palette", openPalette);
        };
    }, [isOpen, openPalette, closePalette]);

    useEffect(() => {
        if (!isOpen) return;
        const t = window.setTimeout(() => inputRef.current?.focus(), 20);
        return () => window.clearTimeout(t);
    }, [isOpen]);

    const openCoinDetail = useCallback(
        (coinId: string) => {
            setIsOpen(false);
            if (!isAuthenticated) {
                navigate("/login");
                return;
            }
            if (location.pathname === "/dashboard") {
                window.dispatchEvent(new CustomEvent("cyphersight:select-coin", { detail: coinId }));
            } else {
                navigate(`/dashboard?coin=${coinId}`);
            }
        },
        [isAuthenticated, location.pathname, navigate]
    );

    const items: PaletteItem[] = useMemo(() => {
        const q = trimmedQuery.toLowerCase();
        const list: PaletteItem[] = [];

        if (isAuthenticated) {
            list.push({
                id: "action-add-tx",
                group: "Actions",
                label: "Add Transaction",
                hint: "Log BUY or SELL",
                icon: <Plus size={15} />,
                onSelect: () => {
                    setIsOpen(false);
                    if (location.pathname !== "/dashboard") navigate("/dashboard");
                    dispatch(openAddModal());
                },
            });
            list.push({
                id: "action-privacy",
                group: "Actions",
                label: isPrivacyMode ? "Disable Privacy Mode" : "Enable Privacy Mode",
                hint: "Shortcut: H",
                icon: isPrivacyMode ? <Eye size={15} /> : <EyeOff size={15} />,
                onSelect: () => {
                    togglePrivacy();
                    setIsOpen(false);
                },
            });
        }

        list.push({
            id: "action-theme",
            group: "Actions",
            label: theme === "dark" ? "Switch to Light Theme" : "Switch to Dark Theme",
            icon: theme === "dark" ? <Sun size={15} /> : <Moon size={15} />,
            onSelect: () => {
                toggleTheme();
                setIsOpen(false);
            },
        });

        for (const code of SUPPORTED_CURRENCIES) {
            const meta = CURRENCY_META[code];
            list.push({
                id: `currency-${code}`,
                group: "Currencies",
                label: `Display Currency: ${code} (${meta.symbol})`,
                hint: currency === code ? "Active" : "Switch",
                icon: <Coins size={15} />,
                onSelect: () => {
                    setCurrency(code);
                    setIsOpen(false);
                },
            });
        }

        if (isAuthenticated) {
            list.push(
                {
                    id: "nav-dashboard",
                    group: "Navigation",
                    label: "Go to Portfolio Overview",
                    icon: <LayoutDashboard size={15} />,
                    onSelect: () => {
                        navigate("/dashboard");
                        setIsOpen(false);
                    },
                },
                {
                    id: "nav-markets",
                    group: "Navigation",
                    label: "Go to Markets & Watchlist",
                    icon: <Coins size={15} />,
                    onSelect: () => {
                        navigate("/dashboard?tab=markets");
                        setIsOpen(false);
                    },
                },
                {
                    id: "nav-activity",
                    group: "Navigation",
                    label: "Go to Activity & Tax Reports",
                    icon: <LayoutDashboard size={15} />,
                    onSelect: () => {
                        navigate("/dashboard?tab=activity");
                        setIsOpen(false);
                    },
                },
                {
                    id: "nav-analytics",
                    group: "Navigation",
                    label: "Go to Analytics & Simulators",
                    icon: <LayoutDashboard size={15} />,
                    onSelect: () => {
                        navigate("/dashboard?tab=analytics");
                        setIsOpen(false);
                    },
                },
                {
                    id: "nav-profile",
                    group: "Navigation",
                    label: "Go to Profile & Settings",
                    icon: <User size={15} />,
                    onSelect: () => {
                        navigate("/profile");
                        setIsOpen(false);
                    },
                }
            );
        }

        list.push({
            id: "nav-home",
            group: "Navigation",
            label: "Go to Landing Page",
            icon: <Home size={15} />,
            onSelect: () => {
                navigate("/");
                setIsOpen(false);
            },
        });

        // Filter non-coin items when searching
        const filteredCore = q
            ? list.filter(
                  (item) =>
                      item.label.toLowerCase().includes(q) ||
                      item.group.toLowerCase().includes(q) ||
                      (item.hint?.toLowerCase().includes(q) ?? false)
              )
            : list.filter((item) => item.group !== "Currencies" || item.id === `currency-${currency}`);

        // Merge local + remote coin hits deduplicated by id
        const seenCoins = new Set<string>();
        const coinItems: PaletteItem[] = [];

        for (const coin of localCoinMatches) {
            if (seenCoins.has(coin.id)) continue;
            seenCoins.add(coin.id);
            coinItems.push({
                id: `coin-${coin.id}`,
                group: "Coins",
                label: `${coin.name} (${coin.symbol.toUpperCase()})`,
                hint: isAuthenticated ? "Open detail" : "Market coin",
                icon: <img src={coin.image} alt="" className="w-4 h-4 rounded-full" />,
                onSelect: () => openCoinDetail(coin.id),
            });
        }

        if (remoteCoins && trimmedQuery.length >= 2) {
            for (const coin of remoteCoins.slice(0, 6)) {
                if (seenCoins.has(coin.id)) continue;
                seenCoins.add(coin.id);
                coinItems.push({
                    id: `coin-${coin.id}`,
                    group: "Coins",
                    label: `${coin.name} (${coin.symbol.toUpperCase()})`,
                    hint: "Open detail",
                    icon: <Coins size={15} />,
                    onSelect: () => openCoinDetail(coin.id),
                });
            }
        }

        return [...coinItems, ...filteredCore];
    }, [
        trimmedQuery,
        isAuthenticated,
        isPrivacyMode,
        theme,
        currency,
        localCoinMatches,
        remoteCoins,
        location.pathname,
        navigate,
        dispatch,
        togglePrivacy,
        toggleTheme,
        setCurrency,
        openCoinDetail,
    ]);

    const activeIndex = items.length === 0 ? 0 : Math.min(selectedIndex, items.length - 1);

    const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (items.length === 0) return;
        if (e.key === "ArrowDown") {
            e.preventDefault();
            setSelectedIndex((prev) => (prev + 1) % items.length);
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setSelectedIndex((prev) => (prev - 1 + items.length) % items.length);
        } else if (e.key === "Enter") {
            e.preventDefault();
            const chosen = items[activeIndex];
            if (chosen) chosen.onSelect();
        }
    };

    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-[120] flex items-start justify-center pt-[12vh] px-4 bg-surface-primary/80"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) setIsOpen(false);
            }}
        >
            <div className="w-full max-w-lg bg-surface-secondary border border-border-primary rounded-sm shadow-2xl overflow-hidden">
                <div className="flex items-center gap-3 px-4 py-3.5 border-b border-border-primary bg-surface-primary/60">
                    <Search size={16} className="text-text-tertiary shrink-0" />
                    <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setSelectedIndex(0);
                        }}
                        onKeyDown={handleInputKeyDown}
                        placeholder="Search coins, switch currency, or run an action..."
                        className="w-full bg-transparent text-sm text-text-primary placeholder-text-tertiary focus:outline-none"
                    />
                    <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-surface-secondary border border-border-primary rounded-sm text-text-tertiary shrink-0">
                        ESC
                    </kbd>
                </div>

                <div className="max-h-80 overflow-y-auto custom-scrollbar py-2">
                    {items.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-text-tertiary">
                            No matching coins or actions found.
                        </div>
                    ) : (
                        items.map((item, idx) => {
                            const active = idx === activeIndex;
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    onMouseEnter={() => setSelectedIndex(idx)}
                                    onClick={item.onSelect}
                                    className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                                        active ? "bg-surface-tertiary text-text-primary" : "text-text-secondary hover:bg-surface-tertiary/60"
                                    }`}
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <span className="text-text-tertiary shrink-0">{item.icon}</span>
                                        <span className="text-sm font-medium truncate">{item.label}</span>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        {item.hint && (
                                            <span className="text-[11px] font-mono text-text-tertiary">
                                                {item.hint}
                                            </span>
                                        )}
                                        {active && <CornerDownLeft size={12} className="text-accent" />}
                                    </div>
                                </button>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
};

export default CommandPalette;
