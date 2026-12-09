import mongoose, { Schema, Document } from "mongoose";

export interface IPortfolio extends Document {
    user: mongoose.Types.ObjectId;
    name: string;
    description?: string;
    isDefault: boolean;
    createdAt: Date;
    updatedAt: Date;
}

const portfolioSchema = new Schema<IPortfolio>(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 40,
        },
        description: {
            type: String,
            trim: true,
            maxlength: 120,
            default: "",
        },
        isDefault: {
            type: Boolean,
            default: false,
        },
    },
    { timestamps: true }
);

portfolioSchema.index({ user: 1, name: 1 }, { unique: true });

const Portfolio = mongoose.model<IPortfolio>("Portfolio", portfolioSchema);

export default Portfolio;
