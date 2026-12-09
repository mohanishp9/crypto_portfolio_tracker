import { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import toast from "react-hot-toast";
import { Wallet, Plus, Trash2, Check, X } from "lucide-react";
import type { RootState } from "../app/store";
import { setActivePortfolioId } from "../features/portfolio/portfolioSlice";
import {
    useCreatePortfolioMutation,
    useDeletePortfolioMutation,
    useGetPortfoliosQuery,
} from "../services/portfolioApi";

const PortfolioSwitcher = () => {
    const dispatch = useDispatch();
    const activePortfolioId = useSelector((state: RootState) => state.portfolio.activePortfolioId);
    const { data, isLoading } = useGetPortfoliosQuery();
    const [createPortfolio, { isLoading: isCreating }] = useCreatePortfolioMutation();
    const [deletePortfolio] = useDeletePortfolioMutation();

    const [showNewForm, setShowNewForm] = useState(false);
    const [newName, setNewName] = useState("");

    const portfolios = data?.portfolios ?? [];

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = newName.trim();
        if (!trimmed) return;
        try {
            const res = await createPortfolio({ name: trimmed }).unwrap();
            toast.success(`Created "${res.portfolio.name}"`);
            dispatch(setActivePortfolioId(res.portfolio._id));
            setNewName("");
            setShowNewForm(false);
        } catch (err: unknown) {
            const error = err as { data?: { message?: string } };
            toast.error(error?.data?.message || "Failed to create portfolio");
        }
    };

    const handleDelete = async (id: string, name: string) => {
        try {
            await deletePortfolio(id).unwrap();
            toast.success(`Deleted "${name}"`);
            if (activePortfolioId === id) {
                dispatch(setActivePortfolioId("all"));
            }
        } catch (err: unknown) {
            const error = err as { data?: { message?: string } };
            toast.error(error?.data?.message || "Delete failed");
        }
    };

    if (isLoading) return null;

    return (
        <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-text-tertiary mr-1">
                <Wallet size={14} className="text-accent" /> Wallets:
            </span>

            <button
                type="button"
                onClick={() => dispatch(setActivePortfolioId("all"))}
                className={`px-3 py-1.5 rounded-sm text-xs font-medium border transition-colors ${
                    activePortfolioId === "all"
                        ? "bg-accent text-white border-accent font-semibold"
                        : "bg-surface-secondary text-text-secondary border-border-primary hover:text-text-primary hover:border-border-secondary"
                }`}
            >
                All Portfolios
            </button>

            {portfolios.map((portfolio) => {
                const isActive = activePortfolioId === portfolio._id;
                return (
                    <div key={portfolio._id} className="inline-flex items-center">
                        <button
                            type="button"
                            onClick={() => dispatch(setActivePortfolioId(portfolio._id))}
                            className={`px-3 py-1.5 text-xs font-medium border transition-colors ${
                                !portfolio.isDefault ? "rounded-l-sm border-r-0" : "rounded-sm"
                            } ${
                                isActive
                                    ? "bg-accent text-white border-accent font-semibold"
                                    : "bg-surface-secondary text-text-secondary border-border-primary hover:text-text-primary hover:border-border-secondary"
                            }`}
                        >
                            {portfolio.name}
                        </button>
                        {!portfolio.isDefault && (
                            <button
                                type="button"
                                onClick={() => handleDelete(portfolio._id, portfolio.name)}
                                title={`Delete ${portfolio.name}`}
                                className={`px-1.5 py-1.5 rounded-r-sm border transition-colors ${
                                    isActive
                                        ? "bg-accent text-white/80 hover:text-white border-accent"
                                        : "bg-surface-secondary text-text-tertiary hover:text-negative border-border-primary"
                                }`}
                            >
                                <Trash2 size={12} />
                            </button>
                        )}
                    </div>
                );
            })}

            {showNewForm ? (
                <form onSubmit={handleCreate} className="inline-flex items-center gap-1">
                    <input
                        type="text"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="e.g. Cold Storage"
                        maxLength={40}
                        autoFocus
                        className="px-2.5 py-1 bg-surface-primary border border-accent rounded-sm text-xs text-text-primary placeholder-text-tertiary focus:outline-none w-36"
                    />
                    <button
                        type="submit"
                        disabled={isCreating || !newName.trim()}
                        className="p-1.5 bg-accent text-white rounded-sm disabled:opacity-50"
                        title="Create portfolio"
                    >
                        <Check size={12} />
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setShowNewForm(false);
                            setNewName("");
                        }}
                        className="p-1.5 bg-surface-secondary border border-border-primary text-text-tertiary hover:text-text-primary rounded-sm"
                        title="Cancel"
                    >
                        <X size={12} />
                    </button>
                </form>
            ) : (
                <button
                    type="button"
                    onClick={() => setShowNewForm(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-surface-secondary border border-dashed border-border-secondary hover:border-accent text-text-tertiary hover:text-accent rounded-sm text-xs font-medium transition-colors"
                >
                    <Plus size={12} /> New Wallet
                </button>
            )}
        </div>
    );
};

export default PortfolioSwitcher;
