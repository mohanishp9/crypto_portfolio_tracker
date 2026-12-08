import express from "express";
import {
    getNotificationsController,
    markAllNotificationsReadController,
    markNotificationReadController,
} from "../controllers/notifications.controller";
import { protect } from "../middleware/auth.middleware";

const router = express.Router();

router.use(protect);

router.get("/", getNotificationsController);
router.patch("/read-all", markAllNotificationsReadController);
router.patch("/:id/read", markNotificationReadController);

export default router;
