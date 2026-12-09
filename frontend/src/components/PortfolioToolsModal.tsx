import { X } from "lucide-react";
import type { PortfolioStatsResponse } from "../types/portfolio.types";
import PortfolioToolsPanel from "./PortfolioToolsPanel";

interface PortfolioToolsModalProps {
    isOpen: boolean;
    onClose: () => void;
    statsData?: PortfolioStatsResponse;
    activePortfolioId: string;
}

const PortfolioToolsModal = ({
    isOpen,
    onClose,
    statsData,
    activePortfolioId,
}: PortfolioToolsModalProps) => {
    if (!isOpen) return null;

    return (
        <div
            className="fixed inset-0 z-[110] flex items-center justify-center px-4 bg-surface-primary/80"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="w-full max-w-3xl max-h-[88vh] overflow-y-auto custom-scrollbar relative rounded-sm shadow-2xl">
                <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close tools modal"
                    className="absolute top-4 right-4 z-10 p-2 text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary rounded-sm transition-colors"
                >
                    <X size={18} />
                </button>
                <PortfolioToolsPanel statsData={statsData} activePortfolioId={activePortfolioId} />
            </div>
        </div>
    );
};

export default PortfolioToolsModal;
