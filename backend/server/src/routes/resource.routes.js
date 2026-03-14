import { Router } from "express";
import { getHospitalResources, upsertHospitalResource } from "../controllers/resource.controller.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.get("/me", requireAuth(["HOSPITAL"]), getHospitalResources);
router.put("/me", requireAuth(["HOSPITAL"]), upsertHospitalResource);
router.put("/:hospitalId", requireAuth(["ADMIN"]), upsertHospitalResource);
router.get("/:hospitalId", requireAuth(["ADMIN"]), getHospitalResources);

export default router;
