import request from "supertest";
import jwt from "jsonwebtoken";
import app from "../app";
import Portfolio from "../models/Portfolio.model";
import Transaction from "../models/Transaction.model";
import User from "../models/User.model";

jest.mock("../models/Portfolio.model");
jest.mock("../models/Transaction.model");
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

const MockedPortfolio = Portfolio as jest.Mocked<typeof Portfolio>;
const MockedTransaction = Transaction as jest.Mocked<typeof Transaction>;
const MockedUser = User as jest.Mocked<typeof User>;

describe("Portfolios Controller Tests", () => {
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

    it("GET /api/portfolios ensures default portfolio and lists all user portfolios", async () => {
        const mockList = [{ _id: "p1", name: "Main Portfolio", isDefault: true }];
        (MockedPortfolio.findOne as jest.Mock).mockReturnValue({
            lean: jest.fn().mockResolvedValue(mockList[0]),
        });
        (MockedPortfolio.find as jest.Mock).mockReturnValue({
            sort: jest.fn().mockReturnValue({
                lean: jest.fn().mockResolvedValue(mockList),
            }),
        });

        const res = await request(app)
            .get("/api/portfolios")
            .set("Authorization", `Bearer ${authToken}`);

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(res.body.portfolios).toHaveLength(1);
        expect(res.body.portfolios[0].name).toBe("Main Portfolio");
    });

    it("POST /api/portfolios creates a custom portfolio", async () => {
        (MockedPortfolio.findOne as jest.Mock).mockResolvedValueOnce(null);
        (MockedPortfolio.create as jest.Mock).mockResolvedValueOnce({
            _id: "p2",
            name: "Cold Storage",
            isDefault: false,
        });

        const res = await request(app)
            .post("/api/portfolios")
            .set("Authorization", `Bearer ${authToken}`)
            .send({ name: "Cold Storage" });

        expect(res.status).toBe(201);
        expect(res.body.portfolio.name).toBe("Cold Storage");
    });

    it("DELETE /api/portfolios/:id blocks deleting default portfolio", async () => {
        (MockedPortfolio.findOne as jest.Mock).mockResolvedValueOnce({
            _id: "p1",
            name: "Main Portfolio",
            isDefault: true,
        });

        const res = await request(app)
            .delete("/api/portfolios/p1")
            .set("Authorization", `Bearer ${authToken}`);

        expect(res.status).toBe(400);
        expect(MockedTransaction.countDocuments).not.toHaveBeenCalled();
    });
});
