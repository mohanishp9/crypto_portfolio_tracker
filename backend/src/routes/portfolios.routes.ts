import express from "express";
import {
    createPortfolioController,
    deletePortfolioController,
    getPortfoliosController,
    updatePortfolioController,
} from "../controllers/portfolios.controller";
import { protect } from "../middleware/auth.middleware";

const router = express.Router();

router.use(protect);

router.get("/", getPortfoliosController);
router.post("/", createPortfolioController);
router.patch("/:id", updatePortfolioController);
router.delete("/:id", deletePortfolioController);

export default router;
