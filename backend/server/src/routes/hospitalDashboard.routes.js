import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import {
  assignPatientBed,
  createAmbulance,
  createDoctor,
  createNurse,
  createPatientAdmission,
  createSchedule,
  deleteDoctor,
  dischargePatient,
  getOverview,
  getResources,
  listAmbulances,
  listEquipment,
  listPatients,
  listStaff,
  updateNurseAvailability,
  updateAmbulance,
  updateDoctorAvailability,
  updateDoctorProfile,
  upsertEquipment,
  upsertResource
} from "../controllers/hospitalDashboard.controller.js";

const router = Router();

router.use(requireAuth(["HOSPITAL"]));

router.get("/overview", getOverview);

router.get("/resources", getResources);
router.put("/resources", upsertResource);

router.get("/patients", listPatients);
router.post("/patients", createPatientAdmission);
router.patch("/patients/:patientId/assign-bed", assignPatientBed);
router.patch("/patients/:patientId/discharge", dischargePatient);

router.get("/staff", listStaff);
router.post("/staff/doctors", createDoctor);
router.patch("/staff/doctors/:doctorId/availability", updateDoctorAvailability);
router.patch("/staff/doctors/:doctorId", updateDoctorProfile);
router.delete("/staff/doctors/:doctorId", deleteDoctor);
router.post("/staff/nurses", createNurse);
router.patch("/staff/nurses/:nurseId/availability", updateNurseAvailability);
router.post("/staff/schedules", createSchedule);

router.get("/equipment", listEquipment);
router.put("/equipment", upsertEquipment);

router.get("/ambulances", listAmbulances);
router.post("/ambulances", createAmbulance);
router.patch("/ambulances/:ambulanceId", updateAmbulance);

export default router;
