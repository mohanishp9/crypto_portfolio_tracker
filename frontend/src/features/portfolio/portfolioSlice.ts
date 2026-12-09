import { createSlice } from '@reduxjs/toolkit';
import type { PayloadAction } from '@reduxjs/toolkit';
import type { Transaction } from '../../types/portfolio.types';

export interface PrefillCoin {
    coinId: string;
    coinName: string;
    coinSymbol: string;
    price?: number;
}

interface PortfolioState {
    selectedTransaction: Transaction | null;
    prefillCoin: PrefillCoin | null;
    activePortfolioId: string;
    isAddModalOpen: boolean;
    isDeleteModalOpen: boolean;
}

const getInitialPortfolioId = (): string => {
    try {
        return localStorage.getItem("cyphersight_active_portfolio") || "all";
    } catch {
        return "all";
    }
};

const initialState: PortfolioState = {
    selectedTransaction: null,
    prefillCoin: null,
    activePortfolioId: getInitialPortfolioId(),
    isAddModalOpen: false,
    isDeleteModalOpen: false,
}

const portfolioSlice = createSlice({
    name: 'portfolio',
    initialState,
    reducers: {
        setSelectedTransaction: (state, action: PayloadAction<Transaction>) => {
            state.selectedTransaction = action.payload;
        },

        clearSelectedTransaction: (state) => {
            state.selectedTransaction = null;
        },

        openAddModal: (state) => {
            state.prefillCoin = null;
            state.isAddModalOpen = true;
        },

        openAddModalWithCoin: (state, action: PayloadAction<PrefillCoin>) => {
            state.selectedTransaction = null;
            state.prefillCoin = action.payload;
            state.isAddModalOpen = true;
        },

        closeAddModal: (state) => {
            state.isAddModalOpen = false;
            state.selectedTransaction = null;
            state.prefillCoin = null;
        },

        openDeleteModal: (state) => {
            state.isDeleteModalOpen = true;
        },

        closeDeleteModal: (state) => {
            state.isDeleteModalOpen = false;
            state.selectedTransaction = null;
        },

        setActivePortfolioId: (state, action: PayloadAction<string>) => {
            state.activePortfolioId = action.payload;
            try {
                localStorage.setItem("cyphersight_active_portfolio", action.payload);
            } catch {
                // Ignore storage errors
            }
        },
    },
});

export const {
    setSelectedTransaction,
    clearSelectedTransaction,
    openAddModal,
    openAddModalWithCoin,
    closeAddModal,
    openDeleteModal,
    closeDeleteModal,
    setActivePortfolioId,
} = portfolioSlice.actions;

export default portfolioSlice.reducer;
