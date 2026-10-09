import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import { initiatePayment, paymobWebhook } from "../controllers/paymentController.js";

const router = express.Router();

router.post("/initiate", authMiddleware, initiatePayment);

router.post("/webhook", paymobWebhook);

export default router;
