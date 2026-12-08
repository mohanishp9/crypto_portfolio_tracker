import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, CheckCheck, TrendingUp } from "lucide-react";
import {
    useGetNotificationsQuery,
    useMarkAllNotificationsReadMutation,
    useMarkNotificationReadMutation,
} from "../services/portfolioApi";

interface NotificationBellProps {
    onSelectCoin?: (coinId: string) => void;
}

const formatRelativeTime = (isoDate: string): string => {
    const diffMs = Date.now() - new Date(isoDate).getTime();
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
};

const NotificationBell = ({ onSelectCoin }: NotificationBellProps) => {
    const [isOpen, setIsOpen] = useState(false);
    const [permission, setPermission] = useState<NotificationPermission>(() =>
        typeof window !== "undefined" && "Notification" in window ? window.Notification.permission : "denied"
    );
    const containerRef = useRef<HTMLDivElement>(null);
    const prevTopIdRef = useRef<string | null>(null);

    const { data } = useGetNotificationsQuery(undefined, {
        pollingInterval: 60_000,
    });
    const [markRead] = useMarkNotificationReadMutation();
    const [markAllRead, { isLoading: isMarkingAll }] = useMarkAllNotificationsReadMutation();

    const notifications = useMemo(() => data?.notifications ?? [], [data?.notifications]);
    const unreadCount = data?.unreadCount ?? 0;

    // Close dropdown on outside click or Escape
    useEffect(() => {
        if (!isOpen) return;
        const onClickOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") setIsOpen(false);
        };
        document.addEventListener("mousedown", onClickOutside);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("mousedown", onClickOutside);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [isOpen]);

    // Trigger optional native browser notification when a new unread notification arrives
    useEffect(() => {
        const newest = notifications[0];
        if (!newest) return;

        if (
            prevTopIdRef.current !== null &&
            prevTopIdRef.current !== newest._id &&
            !newest.isRead &&
            typeof window !== "undefined" &&
            "Notification" in window &&
            window.Notification.permission === "granted"
        ) {
            try {
                new window.Notification(newest.title, { body: newest.message });
            } catch {
                // Ignore browser notification errors
            }
        }
        prevTopIdRef.current = newest._id;
    }, [notifications]);

    const handleEnableDesktopAlerts = async () => {
        if (typeof window === "undefined" || !("Notification" in window)) return;
        const result = await window.Notification.requestPermission();
        setPermission(result);
    };

    const handleItemClick = async (id: string, isRead: boolean, coinId?: string) => {
        if (!isRead) {
            try {
                await markRead(id).unwrap();
            } catch {
                // Ignore
            }
        }
        if (coinId && onSelectCoin) {
            onSelectCoin(coinId);
            setIsOpen(false);
        }
    };

    return (
        <div ref={containerRef} className="relative">
            <button
                type="button"
                onClick={() => setIsOpen((prev) => !prev)}
                title="Notifications"
                aria-label="Notifications"
                className="relative p-2 rounded-sm text-text-secondary hover:text-text-primary hover:bg-surface-tertiary transition-colors"
            >
                <Bell size={18} strokeWidth={1.5} />
                {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-accent text-white text-[10px] font-mono font-semibold flex items-center justify-center">
                        {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                )}
            </button>

            {isOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-surface-secondary border border-border-primary rounded-sm shadow-2xl z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-border-primary flex items-center justify-between bg-surface-primary/60">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-text-primary">Notifications</span>
                            {unreadCount > 0 && (
                                <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-sm bg-accent-subtle text-accent">
                                    {unreadCount} new
                                </span>
                            )}
                        </div>
                        {unreadCount > 0 && (
                            <button
                                type="button"
                                disabled={isMarkingAll}
                                onClick={() => markAllRead()}
                                className="text-xs text-text-tertiary hover:text-accent flex items-center gap-1 transition-colors disabled:opacity-50"
                            >
                                <CheckCheck size={13} /> Mark all read
                            </button>
                        )}
                    </div>

                    {permission === "default" && (
                        <div className="px-4 py-2.5 bg-surface-tertiary/60 border-b border-border-primary flex items-center justify-between gap-2">
                            <span className="text-xs text-text-secondary">Get browser alerts while tab is open</span>
                            <button
                                type="button"
                                onClick={handleEnableDesktopAlerts}
                                className="text-xs font-medium text-accent hover:underline shrink-0"
                            >
                                Enable
                            </button>
                        </div>
                    )}

                    <div className="max-h-80 overflow-y-auto custom-scrollbar divide-y divide-border-primary/50">
                        {notifications.length === 0 ? (
                            <div className="px-4 py-10 text-center text-xs text-text-tertiary">
                                No notifications yet. Triggered price alerts will appear here.
                            </div>
                        ) : (
                            notifications.map((item) => (
                                <button
                                    key={item._id}
                                    type="button"
                                    onClick={() => handleItemClick(item._id, item.isRead, item.coinId)}
                                    className={`w-full text-left px-4 py-3 hover:bg-surface-tertiary/70 transition-colors flex items-start gap-3 ${
                                        item.isRead ? "opacity-70" : "bg-accent-subtle/20"
                                    }`}
                                >
                                    <div className="mt-0.5 p-1.5 rounded-sm bg-surface-primary border border-border-primary text-accent shrink-0">
                                        <TrendingUp size={13} />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-semibold text-text-primary truncate">
                                                {item.title}
                                            </span>
                                            <span className="text-[11px] font-mono text-text-tertiary shrink-0">
                                                {formatRelativeTime(item.createdAt)}
                                            </span>
                                        </div>
                                        <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                                            {item.message}
                                        </p>
                                    </div>
                                    {!item.isRead && (
                                        <span className="w-2 h-2 rounded-full bg-accent mt-1.5 shrink-0" />
                                    )}
                                </button>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default NotificationBell;
