import { Router } from "express";
import authRoutes from "./auth.routes.js";
import hospitalRoutes from "./hospital.routes.js";
import resourceRoutes from "./resource.routes.js";
import emergencyRoutes from "./emergency.routes.js";
import analyticsRoutes from "./analytics.routes.js";
import hospitalDashboardRoutes from "./hospitalDashboard.routes.js";

const router = Router();

router.get("/health", (req, res) => {
  res.json({ ok: true, service: "healthcare-coordination-api" });
});

router.use("/auth", authRoutes);
router.use("/hospitals", hospitalRoutes);
router.use("/resources", resourceRoutes);
router.use("/emergency", emergencyRoutes);
router.use("/analytics", analyticsRoutes);
router.use("/hospital-dashboard", hospitalDashboardRoutes);

export default router;
