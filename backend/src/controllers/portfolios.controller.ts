import { Request, Response } from "express";
import Portfolio from "../models/Portfolio.model";
import Transaction from "../models/Transaction.model";
import { asyncHandler } from "../utils/asyncHandler";
import { portfolioSchema } from "../utils/portfolioValidation";
import { ensureDefaultPortfolio } from "../services/portfolio.service";

const ensureUserId = (req: Request): string => {
    const userId = req.user?._id?.toString();
    if (!userId) {
        throw new Error("Not authenticated");
    }
    return userId;
};

export const getPortfoliosController = asyncHandler(async (req: Request, res: Response) => {
    const userId = ensureUserId(req);
    await ensureDefaultPortfolio(userId);

    const portfolios = await Portfolio.find({ user: userId })
        .sort({ isDefault: -1, createdAt: 1 })
        .lean();

    res.status(200).json({
        success: true,
        portfolios,
    });
});

export const createPortfolioController = asyncHandler(async (req: Request, res: Response) => {
    const userId = ensureUserId(req);
    const { name, description } = portfolioSchema.parse(req.body);

    const existing = await Portfolio.findOne({ user: userId, name });
    if (existing) {
        res.status(400);
        throw new Error("A portfolio with this name already exists");
    }

    const portfolio = await Portfolio.create({
        user: userId,
        name,
        description: description ?? "",
        isDefault: false,
    });

    res.status(201).json({
        success: true,
        portfolio,
    });
});

export const updatePortfolioController = asyncHandler(async (req: Request, res: Response) => {
    const userId = ensureUserId(req);
    const { name, description } = portfolioSchema.parse(req.body);

    const duplicate = await Portfolio.findOne({
        user: userId,
        name,
        _id: { $ne: req.params.id },
    });
    if (duplicate) {
        res.status(400);
        throw new Error("A portfolio with this name already exists");
    }

    const portfolio = await Portfolio.findOneAndUpdate(
        { _id: req.params.id, user: userId },
        { name, ...(description !== undefined ? { description } : {}) },
        { new: true, runValidators: true }
    );

    if (!portfolio) {
        res.status(404);
        throw new Error("Portfolio not found");
    }

    res.status(200).json({
        success: true,
        portfolio,
    });
});

export const deletePortfolioController = asyncHandler(async (req: Request, res: Response) => {
    const userId = ensureUserId(req);
    const portfolio = await Portfolio.findOne({ _id: req.params.id, user: userId });

    if (!portfolio) {
        res.status(404);
        throw new Error("Portfolio not found");
    }

    if (portfolio.isDefault) {
        res.status(400);
        throw new Error("Cannot delete your default portfolio");
    }

    const txCount = await Transaction.countDocuments({ user: userId, portfolio: portfolio._id });
    if (txCount > 0) {
        res.status(400);
        throw new Error("Move or delete transactions inside this portfolio before deleting it");
    }

    await portfolio.deleteOne();

    res.status(200).json({
        success: true,
        id: req.params.id,
    });
});
