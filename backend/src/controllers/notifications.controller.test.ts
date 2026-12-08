import request from "supertest";
import jwt from "jsonwebtoken";
import app from "../app";
import Notification from "../models/Notification.model";
import User from "../models/User.model";

jest.mock("../models/Notification.model");
jest.mock("../models/User.model");
jest.mock("../config/redis", () => ({
    redis: {
        get: jest.fn(),
        set: jest.fn(),
        setex: jest.fn(),
        del: jest.fn(),
    },
}));
jest.mock("express-rate-limit", () => ({
    rateLimit: jest.fn().mockReturnValue((_req: any, _res: any, next: any) => next()),
}));

const MockedNotification = Notification as jest.Mocked<typeof Notification>;
const MockedUser = User as jest.Mocked<typeof User>;

describe("Notifications Controller Tests", () => {
    let authToken: string;

    beforeAll(() => {
        process.env.JWT_SECRET = "testjwtsecrettokenrotation123";
        process.env.ACCESS_TOKEN_SECRET = "testjwtsecrettokenrotation123";
        authToken = jwt.sign({ id: "user123" }, process.env.ACCESS_TOKEN_SECRET);
    });

    beforeEach(() => {
        jest.clearAllMocks();
        (MockedUser.findById as jest.Mock).mockReturnValue({
            select: jest.fn().mockResolvedValue({
                _id: "user123",
                name: "Test User",
                email: "test@example.com",
            }),
        });
    });

    it("GET /api/notifications returns latest notifications and unread count", async () => {
        const mockNotifications = [
            {
                _id: "n1",
                type: "PRICE_ALERT",
                title: "Bitcoin Alert",
                message: "Crossed above $100,000",
                coinId: "bitcoin",
                isRead: false,
            },
        ];

        (MockedNotification.find as jest.Mock).mockReturnValue({
            sort: jest.fn().mockReturnValue({
                limit: jest.fn().mockReturnValue({
                    lean: jest.fn().mockResolvedValue(mockNotifications),
                }),
            }),
        });
        (MockedNotification.countDocuments as jest.Mock).mockResolvedValueOnce(1);

        const res = await request(app)
            .get("/api/notifications")
            .set("Authorization", `Bearer ${authToken}`);

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.unreadCount).toBe(1);
        expect(res.body.notifications).toHaveLength(1);
    });

    it("PATCH /api/notifications/:id/read marks a single notification as read", async () => {
        (MockedNotification.findOneAndUpdate as jest.Mock).mockResolvedValueOnce({
            _id: "n1",
            isRead: true,
        });

        const res = await request(app)
            .patch("/api/notifications/n1/read")
            .set("Authorization", `Bearer ${authToken}`);

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.notification.isRead).toBe(true);
    });

    it("PATCH /api/notifications/read-all marks all user notifications as read", async () => {
        (MockedNotification.updateMany as jest.Mock).mockResolvedValueOnce({ modifiedCount: 3 });

        const res = await request(app)
            .patch("/api/notifications/read-all")
            .set("Authorization", `Bearer ${authToken}`);

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
    });
});
