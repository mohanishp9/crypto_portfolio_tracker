import mongoose, { Schema, Document } from "mongoose";

export interface INotification extends Document {
    user: mongoose.Types.ObjectId;
    type: "PRICE_ALERT" | "SYSTEM";
    title: string;
    message: string;
    coinId?: string;
    coinSymbol?: string;
    alertId?: mongoose.Types.ObjectId;
    isRead: boolean;
    createdAt: Date;
    updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        type: {
            type: String,
            enum: ["PRICE_ALERT", "SYSTEM"],
            default: "PRICE_ALERT",
        },
        title: {
            type: String,
            required: true,
            trim: true,
        },
        message: {
            type: String,
            required: true,
            trim: true,
        },
        coinId: {
            type: String,
            trim: true,
        },
        coinSymbol: {
            type: String,
            trim: true,
        },
        alertId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "PriceAlert",
        },
        isRead: {
            type: Boolean,
            default: false,
        },
    },
    { timestamps: true }
);

notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 }); // Auto-clean after 30 days

const Notification = mongoose.model<INotification>("Notification", notificationSchema);

export default Notification;
