import { Router } from "express";
import { createEmergencyRequest, decideEmergencyRequest, getEmergencyQueue } from "../controllers/emergency.controller.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.post("/", createEmergencyRequest);
router.get("/queue", requireAuth(["ADMIN", "HOSPITAL"]), getEmergencyQueue);
router.post("/:requestId/decision", requireAuth(["HOSPITAL"]), decideEmergencyRequest);

export default router;
