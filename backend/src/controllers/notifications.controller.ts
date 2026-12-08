import { Request, Response } from "express";
import Notification from "../models/Notification.model";
import { asyncHandler } from "../utils/asyncHandler";

export const getNotificationsController = asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!._id;

    const [notifications, unreadCount] = await Promise.all([
        Notification.find({ user: userId })
            .sort({ createdAt: -1 })
            .limit(20)
            .lean(),
        Notification.countDocuments({ user: userId, isRead: false }),
    ]);

    res.status(200).json({
        success: true,
        notifications,
        unreadCount,
    });
});

export const markNotificationReadController = asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!._id;
    const { id } = req.params;

    const notification = await Notification.findOneAndUpdate(
        { _id: id, user: userId },
        { isRead: true },
        { new: true }
    );

    if (!notification) {
        res.status(404);
        throw new Error("Notification not found");
    }

    res.status(200).json({
        success: true,
        notification,
    });
});

export const markAllNotificationsReadController = asyncHandler(async (req: Request, res: Response) => {
    const userId = req.user!._id;

    await Notification.updateMany(
        { user: userId, isRead: false },
        { isRead: true }
    );

    res.status(200).json({
        success: true,
    });
});
