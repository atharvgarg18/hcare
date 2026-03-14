import { Router } from "express";
import { getAdminMetrics, getHospitalMetrics } from "../controllers/analytics.controller.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.get("/admin", requireAuth(["ADMIN"]), getAdminMetrics);
router.get("/hospital", requireAuth(["HOSPITAL"]), getHospitalMetrics);

export default router;
