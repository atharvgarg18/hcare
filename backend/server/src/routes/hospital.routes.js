import { Router } from "express";
import { createHospital, listHospitals, approveHospital } from "../controllers/hospital.controller.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

router.get("/", requireAuth(["ADMIN"]), listHospitals);
router.post("/", requireAuth(["ADMIN"]), createHospital);
router.patch("/:hospitalId/approve", requireAuth(["ADMIN"]), approveHospital);

export default router;
