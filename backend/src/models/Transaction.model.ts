import mongoose, { Schema } from "mongoose";
import { ITransaction } from "../types/portfolio.types";


const transcationSchema = new Schema<ITransaction>(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        portfolio: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Portfolio",
        },
        coinId: {
            type: String,
            required: true,
        },
        coinSymbol: {
            type: String,
            required: true,
        },
        coinName: {
            type: String,
            required: true,
        },
        type: {
            type: String,
            enum: ["BUY", "SELL"],
            required: true,
        },
        quantity: {
            type: Number,
            required: true,
        },
        price: {
            type: Number,
            required: true,
        },
        fee: {
            type: Number,
            default: 0,
        },
        originalCurrency: {
            type: String,
            enum: ["USD", "EUR", "INR", "GBP"],
            default: "USD",
        },
        originalPrice: {
            type: Number,
        },
        originalFee: {
            type: Number,
        },
        fxRateAtTx: {
            type: Number,
            default: 1,
        },
        timestamp: {
            type: Date,
            default: Date.now,
        },
    },
    { timestamps: true }
);

transcationSchema.index({ user: 1, timestamp: -1 });
transcationSchema.index({ user: 1, portfolio: 1, timestamp: -1 });
transcationSchema.index({ user: 1, coinId: 1 });

const Transaction = mongoose.model<ITransaction>("Transaction", transcationSchema);

export default Transaction;