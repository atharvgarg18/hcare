import { Router } from "express";
import { login, requestOtp, verifyOtpCode } from "../controllers/auth.controller.js";

const router = Router();

router.post("/login", login);
router.post("/otp/request", requestOtp);
router.post("/otp/verify", verifyOtpCode);

export default router;
