import toast from "react-hot-toast";
import { Share2, Copy, RefreshCw, Shield, EyeOff } from "lucide-react";
import { useGetShareConfigQuery, useUpdateShareConfigMutation } from "../services/portfolioApi";

const SharePortfolioCard = () => {
    const { data, isLoading } = useGetShareConfigQuery();
    const [updateShare, { isLoading: isUpdating }] = useUpdateShareConfigMutation();

    const config = data?.shareConfig;
    const shareUrl =
        config?.shareId && typeof window !== "undefined"
            ? `${window.location.origin}/share/${config.shareId}`
            : "";

    const handleToggleEnabled = async () => {
        try {
            const next = !(config?.enabled ?? false);
            await updateShare({ enabled: next }).unwrap();
            toast.success(next ? "Public share link enabled" : "Public share link disabled");
        } catch {
            toast.error("Failed to update share settings");
        }
    };

    const handleToggleHideBalances = async () => {
        try {
            const next = !(config?.hideBalances ?? true);
            await updateShare({ hideBalances: next }).unwrap();
            toast.success(next ? "Balances hidden on shared link" : "Full balances visible on shared link");
        } catch {
            toast.error("Failed to update privacy setting");
        }
    };

    const handleRegenerate = async () => {
        try {
            await updateShare({ regenerate: true, enabled: true }).unwrap();
            toast.success("Generated a new share link (old link revoked)");
        } catch {
            toast.error("Failed to regenerate link");
        }
    };

    const handleCopy = async () => {
        if (!shareUrl) return;
        try {
            await navigator.clipboard.writeText(shareUrl);
            toast.success("Share link copied to clipboard");
        } catch {
            toast.error("Could not copy link");
        }
    };

    if (isLoading) {
        return (
            <div className="p-6 bg-surface-secondary border border-border-primary rounded-sm text-xs text-text-tertiary">
                Loading share settings...
            </div>
        );
    }

    return (
        <div className="p-6 bg-surface-secondary border border-border-primary rounded-sm space-y-4">
            <div className="flex items-start justify-between gap-4">
                <div>
                    <p className="text-xs font-medium text-accent flex items-center gap-1.5">
                        <Share2 size={13} /> Public Read-Only Link
                    </p>
                    <h3 className="font-semibold text-lg text-text-primary tracking-tight mt-1">
                        Share Portfolio
                    </h3>
                    <p className="text-xs text-text-secondary mt-1">
                        Share your allocation and ROI without exposing your account or exact net worth.
                    </p>
                </div>

                <button
                    type="button"
                    disabled={isUpdating}
                    onClick={handleToggleEnabled}
                    className={`px-3.5 py-1.5 rounded-sm text-xs font-semibold border transition-colors shrink-0 disabled:opacity-50 ${
                        config?.enabled
                            ? "bg-positive-subtle text-positive border-positive/30"
                            : "bg-surface-primary text-text-secondary border-border-primary hover:border-accent"
                    }`}
                >
                    {config?.enabled ? "Enabled" : "Enable Link"}
                </button>
            </div>

            <div className="flex items-center justify-between gap-3 p-3 bg-surface-primary border border-border-primary rounded-sm">
                <div className="flex items-center gap-2.5">
                    {config?.hideBalances ? (
                        <EyeOff size={15} className="text-accent shrink-0" />
                    ) : (
                        <Shield size={15} className="text-text-tertiary shrink-0" />
                    )}
                    <div>
                        <div className="text-xs font-semibold text-text-primary">
                            Hide Exact Balances (Recommended)
                        </div>
                        <div className="text-[11px] text-text-tertiary">
                            Strips dollar amounts &amp; quantities server-side—only % allocation and ROI are shared.
                        </div>
                    </div>
                </div>
                <button
                    type="button"
                    disabled={isUpdating}
                    onClick={handleToggleHideBalances}
                    className={`px-2.5 py-1 rounded-sm text-xs font-mono border transition-colors shrink-0 ${
                        config?.hideBalances
                            ? "bg-accent text-white border-accent"
                            : "bg-surface-secondary text-text-tertiary border-border-primary"
                    }`}
                >
                    {config?.hideBalances ? "ON" : "OFF"}
                </button>
            </div>

            {config?.enabled && shareUrl && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                        type="text"
                        readOnly
                        value={shareUrl}
                        className="flex-1 min-w-[200px] px-3 py-2 bg-surface-primary border border-border-primary rounded-sm font-mono text-xs text-text-secondary focus:outline-none"
                    />
                    <button
                        type="button"
                        onClick={handleCopy}
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-accent-subtle border border-accent/30 text-accent rounded-sm text-xs font-semibold hover:bg-accent/20 transition-colors"
                    >
                        <Copy size={13} /> Copy
                    </button>
                    <button
                        type="button"
                        disabled={isUpdating}
                        onClick={handleRegenerate}
                        title="Revoke current URL and generate a new one"
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-surface-primary border border-border-primary text-text-secondary hover:text-text-primary rounded-sm text-xs font-medium transition-colors"
                    >
                        <RefreshCw size={13} /> Reset URL
                    </button>
                </div>
            )}
        </div>
    );
};

export default SharePortfolioCard;
