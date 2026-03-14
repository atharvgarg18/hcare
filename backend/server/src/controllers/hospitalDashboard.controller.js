import { z } from "zod";
import { supabaseAdmin } from "../config/supabase.js";
import { HttpError } from "../utils/httpError.js";
import { emitHospitalEvent } from "../services/realtimeService.js";

const resourceSchema = z.object({
  resourceType: z.enum(["ICU_BED", "NORMAL_BED", "VENTILATOR", "AMBULANCE", "EMERGENCY_DOCTOR"]),
  totalCount: z.coerce.number().int().min(0),
  availableCount: z.coerce.number().int().min(0),
  isBlocked: z.boolean().default(false)
});

const patientSchema = z.object({
  fullName: z.string().min(2),
  age: z.coerce.number().int().min(0).max(120),
  gender: z.enum(["MALE", "FEMALE", "OTHER"]),
  conditionSummary: z.string().min(2),
  bedType: z.enum(["ICU_BED", "NORMAL_BED"]).nullable().optional(),
  bedNumber: z.string().nullable().optional(),
  doctorAssigned: z.string().nullable().optional()
});

const doctorSchema = z.object({
  fullName: z.string().min(2),
  specialization: z.string().min(2),
  shiftStart: z.string().datetime().optional(),
  shiftEnd: z.string().datetime().optional(),
  isAvailable: z.boolean().default(true)
});

const nurseSchema = z.object({
  fullName: z.string().min(2),
  ward: z.string().min(2),
  shiftStart: z.string().datetime().optional(),
  shiftEnd: z.string().datetime().optional(),
  isAvailable: z.boolean().default(true)
});

const scheduleSchema = z.object({
  staffType: z.enum(["DOCTOR", "NURSE", "OTHER"]),
  staffName: z.string().min(2),
  shiftStart: z.string().datetime(),
  shiftEnd: z.string().datetime(),
  isOnDuty: z.boolean().default(false)
});

const equipmentSchema = z.object({
  equipmentName: z.string().min(2),
  totalCount: z.coerce.number().int().min(0),
  availableCount: z.coerce.number().int().min(0),
  maintenanceCount: z.coerce.number().int().min(0).default(0)
});

const ambulanceSchema = z.object({
  vehicleNumber: z.string().min(2),
  driverName: z.string().nullable().optional(),
  driverPhone: z.string().nullable().optional(),
  status: z.enum(["AVAILABLE", "DISPATCHED", "OFFLINE"]).default("AVAILABLE"),
  etaMinutes: z.coerce.number().int().min(0).nullable().optional(),
  currentLatitude: z.coerce.number().nullable().optional(),
  currentLongitude: z.coerce.number().nullable().optional()
});

const getHospitalId = (req) => {
  const hospitalId = req.user.hospitalId;
  if (!hospitalId) throw new HttpError(403, "Hospital context missing in token");
  return hospitalId;
};

export const getOverview = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);

    const [resources, requests, ambulances, patients] = await Promise.all([
      supabaseAdmin
        .from("hospital_resources")
        .select("resource_type, total_count, available_count")
        .eq("hospital_id", hospitalId),
      supabaseAdmin
        .from("emergency_requests")
        .select("id, status, created_at, approved_at")
        .eq("assigned_hospital_id", hospitalId),
      supabaseAdmin
        .from("ambulances")
        .select("id, status")
        .eq("hospital_id", hospitalId),
      supabaseAdmin
        .from("hospital_patients")
        .select("id, admission_status")
        .eq("hospital_id", hospitalId)
    ]);

    if (resources.error || requests.error || ambulances.error || patients.error) {
      throw new HttpError(500, "Failed to load overview metrics");
    }

    const occupancy = (resources.data ?? []).map((item) => {
      const occupied = Math.max(0, item.total_count - item.available_count);
      const occupancyRate = item.total_count > 0 ? Number(((occupied / item.total_count) * 100).toFixed(2)) : 0;
      return {
        resourceType: item.resource_type,
        occupancyRate
      };
    });

    const requestRows = requests.data ?? [];
    const approvedRows = requestRows.filter((row) => row.approved_at);
    const avgResponseSeconds =
      approvedRows.length > 0
        ? Math.round(
            approvedRows.reduce((sum, row) => {
              return sum + Math.max(0, (new Date(row.approved_at).getTime() - new Date(row.created_at).getTime()) / 1000);
            }, 0) / approvedRows.length
          )
        : 0;

    const ambulanceRows = ambulances.data ?? [];
    const dispatched = ambulanceRows.filter((row) => row.status === "DISPATCHED").length;
    const ambulanceUtilization = ambulanceRows.length > 0 ? Number(((dispatched / ambulanceRows.length) * 100).toFixed(2)) : 0;

    const patientRows = patients.data ?? [];
    const admitted = patientRows.filter((row) => row.admission_status === "ADMITTED").length;

    const approvedCount = requestRows.filter((row) => row.status === "APPROVED").length;
    const handledCount = requestRows.filter((row) => ["APPROVED", "UNFULFILLED", "CANCELLED"].includes(row.status)).length;
    const performanceScore = handledCount > 0 ? Number(((approvedCount / handledCount) * 100).toFixed(2)) : 100;

    res.json({
      bedOccupancy: occupancy.filter((item) => ["ICU_BED", "NORMAL_BED"].includes(item.resourceType)),
      ambulanceUtilization,
      averageResponseSeconds: avgResponseSeconds,
      performanceScore,
      activeAdmissions: admitted,
      totalEmergencyRequests: requestRows.length
    });
  } catch (error) {
    next(error);
  }
};

export const getResources = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const { data, error } = await supabaseAdmin
      .from("hospital_resources")
      .select("id, resource_type, total_count, available_count, reserved_count, is_blocked")
      .eq("hospital_id", hospitalId)
      .order("resource_type");

    if (error) throw new HttpError(500, error.message);
    res.json(data ?? []);
  } catch (error) {
    next(error);
  }
};

export const upsertResource = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const body = resourceSchema.parse(req.body);

    const payload = {
      hospital_id: hospitalId,
      resource_type: body.resourceType,
      total_count: body.totalCount,
      available_count: body.availableCount,
      is_blocked: body.isBlocked
    };

    const { error } = await supabaseAdmin.from("hospital_resources").upsert(payload, {
      onConflict: "hospital_id,resource_type"
    });

    if (error) throw new HttpError(500, error.message);

    emitHospitalEvent(hospitalId, "resource:updated", payload);
    res.json({ updated: true });
  } catch (error) {
    next(error);
  }
};

export const listPatients = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const { data, error } = await supabaseAdmin
      .from("hospital_patients")
      .select("*")
      .eq("hospital_id", hospitalId)
      .order("admitted_at", { ascending: false });

    if (error) throw new HttpError(500, error.message);
    res.json(data ?? []);
  } catch (error) {
    next(error);
  }
};

export const createPatientAdmission = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const body = patientSchema.parse(req.body);

    const payload = {
      hospital_id: hospitalId,
      full_name: body.fullName,
      age: body.age,
      gender: body.gender,
      condition_summary: body.conditionSummary,
      bed_type: body.bedType ?? null,
      bed_number: body.bedNumber ?? null,
      doctor_assigned: body.doctorAssigned ?? null,
      admission_status: "ADMITTED"
    };

    const { data, error } = await supabaseAdmin.from("hospital_patients").insert(payload).select("*").single();

    if (error) throw new HttpError(500, error.message);
    res.status(201).json(data);
  } catch (error) {
    next(error);
  }
};

export const assignPatientBed = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const { patientId } = req.params;
    const body = z
      .object({
        bedType: z.enum(["ICU_BED", "NORMAL_BED"]),
        bedNumber: z.string().min(1),
        doctorAssigned: z.string().nullable().optional()
      })
      .parse(req.body);

    const { error } = await supabaseAdmin
      .from("hospital_patients")
      .update({ bed_type: body.bedType, bed_number: body.bedNumber, doctor_assigned: body.doctorAssigned ?? null })
      .eq("id", patientId)
      .eq("hospital_id", hospitalId);

    if (error) throw new HttpError(500, error.message);
    res.json({ updated: true });
  } catch (error) {
    next(error);
  }
};

export const dischargePatient = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const { patientId } = req.params;

    const { error } = await supabaseAdmin
      .from("hospital_patients")
      .update({ admission_status: "DISCHARGED", discharged_at: new Date().toISOString() })
      .eq("id", patientId)
      .eq("hospital_id", hospitalId);

    if (error) throw new HttpError(500, error.message);
    res.json({ discharged: true });
  } catch (error) {
    next(error);
  }
};

export const listStaff = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const [doctors, nurses, schedules] = await Promise.all([
      supabaseAdmin.from("doctors").select("*").eq("hospital_id", hospitalId).order("created_at", { ascending: false }),
      supabaseAdmin.from("hospital_nurses").select("*").eq("hospital_id", hospitalId).order("created_at", { ascending: false }),
      supabaseAdmin.from("staff_schedules").select("*").eq("hospital_id", hospitalId).order("shift_start", { ascending: true })
    ]);

    if (doctors.error || nurses.error || schedules.error) {
      throw new HttpError(500, "Failed to load staff records");
    }

    res.json({
      doctors: doctors.data ?? [],
      nurses: nurses.data ?? [],
      schedules: schedules.data ?? []
    });
  } catch (error) {
    next(error);
  }
};

export const createDoctor = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const body = doctorSchema.parse(req.body);

    const { data, error } = await supabaseAdmin
      .from("doctors")
      .insert({
        hospital_id: hospitalId,
        full_name: body.fullName,
        specialization: body.specialization,
        shift_start: body.shiftStart ?? null,
        shift_end: body.shiftEnd ?? null,
        is_available: body.isAvailable
      })
      .select("*")
      .single();

    if (error) throw new HttpError(500, error.message);
    res.status(201).json(data);
  } catch (error) {
    next(error);
  }
};

export const updateDoctorAvailability = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const { doctorId } = req.params;
    const body = z.object({ isAvailable: z.boolean() }).parse(req.body);

    const { error } = await supabaseAdmin
      .from("doctors")
      .update({ is_available: body.isAvailable })
      .eq("id", doctorId)
      .eq("hospital_id", hospitalId);

    if (error) throw new HttpError(500, error.message);
    res.json({ updated: true });
  } catch (error) {
    next(error);
  }
};

export const updateDoctorProfile = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const { doctorId } = req.params;
    const body = z
      .object({
        fullName: z.string().min(2).optional(),
        specialization: z.string().min(2).optional(),
        shiftStart: z.string().datetime().nullable().optional(),
        shiftEnd: z.string().datetime().nullable().optional()
      })
      .parse(req.body);

    const payload = {
      full_name: body.fullName,
      specialization: body.specialization,
      shift_start: body.shiftStart,
      shift_end: body.shiftEnd
    };

    Object.keys(payload).forEach((key) => {
      if (payload[key] === undefined) delete payload[key];
    });

    const { data, error } = await supabaseAdmin
      .from("doctors")
      .update(payload)
      .eq("id", doctorId)
      .eq("hospital_id", hospitalId)
      .select("*")
      .single();

    if (error) throw new HttpError(500, error.message);
    res.json(data);
  } catch (error) {
    next(error);
  }
};

export const deleteDoctor = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const { doctorId } = req.params;

    const { error } = await supabaseAdmin
      .from("doctors")
      .delete()
      .eq("id", doctorId)
      .eq("hospital_id", hospitalId);

    if (error) throw new HttpError(500, error.message);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const createNurse = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const body = nurseSchema.parse(req.body);

    const { data, error } = await supabaseAdmin
      .from("hospital_nurses")
      .insert({
        hospital_id: hospitalId,
        full_name: body.fullName,
        ward: body.ward,
        shift_start: body.shiftStart ?? null,
        shift_end: body.shiftEnd ?? null,
        is_available: body.isAvailable
      })
      .select("*")
      .single();

    if (error) throw new HttpError(500, error.message);
    res.status(201).json(data);
  } catch (error) {
    next(error);
  }
};

export const updateNurseAvailability = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const { nurseId } = req.params;
    const body = z.object({ isAvailable: z.boolean() }).parse(req.body);

    const { error } = await supabaseAdmin
      .from("hospital_nurses")
      .update({ is_available: body.isAvailable })
      .eq("id", nurseId)
      .eq("hospital_id", hospitalId);

    if (error) throw new HttpError(500, error.message);
    res.json({ updated: true });
  } catch (error) {
    next(error);
  }
};

export const createSchedule = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const body = scheduleSchema.parse(req.body);

    const { data, error } = await supabaseAdmin
      .from("staff_schedules")
      .insert({
        hospital_id: hospitalId,
        staff_type: body.staffType,
        staff_name: body.staffName,
        shift_start: body.shiftStart,
        shift_end: body.shiftEnd,
        is_on_duty: body.isOnDuty
      })
      .select("*")
      .single();

    if (error) throw new HttpError(500, error.message);
    res.status(201).json(data);
  } catch (error) {
    next(error);
  }
};

export const listEquipment = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const { data, error } = await supabaseAdmin
      .from("medical_equipment")
      .select("*")
      .eq("hospital_id", hospitalId)
      .order("equipment_name");

    if (error) throw new HttpError(500, error.message);
    res.json(data ?? []);
  } catch (error) {
    next(error);
  }
};

export const upsertEquipment = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const body = equipmentSchema.parse(req.body);

    const payload = {
      hospital_id: hospitalId,
      equipment_name: body.equipmentName,
      total_count: body.totalCount,
      available_count: body.availableCount,
      maintenance_count: body.maintenanceCount
    };

    const { error } = await supabaseAdmin.from("medical_equipment").upsert(payload, {
      onConflict: "hospital_id,equipment_name"
    });

    if (error) throw new HttpError(500, error.message);
    res.json({ updated: true });
  } catch (error) {
    next(error);
  }
};

export const listAmbulances = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const { data, error } = await supabaseAdmin
      .from("ambulances")
      .select("*")
      .eq("hospital_id", hospitalId)
      .order("updated_at", { ascending: false });

    if (error) throw new HttpError(500, error.message);
    res.json(data ?? []);
  } catch (error) {
    next(error);
  }
};

export const createAmbulance = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const body = ambulanceSchema.parse(req.body);

    const payload = {
      hospital_id: hospitalId,
      vehicle_number: body.vehicleNumber,
      driver_name: body.driverName ?? null,
      driver_phone: body.driverPhone ?? null,
      status: body.status,
      eta_minutes: body.etaMinutes ?? null,
      current_latitude: body.currentLatitude ?? null,
      current_longitude: body.currentLongitude ?? null
    };

    const { data, error } = await supabaseAdmin.from("ambulances").insert(payload).select("*").single();

    if (error) throw new HttpError(500, error.message);
    emitHospitalEvent(hospitalId, "ambulance:updated", data);
    res.status(201).json(data);
  } catch (error) {
    next(error);
  }
};

export const updateAmbulance = async (req, res, next) => {
  try {
    const hospitalId = getHospitalId(req);
    const { ambulanceId } = req.params;
    const body = ambulanceSchema.partial().parse(req.body);

    const payload = {
      vehicle_number: body.vehicleNumber,
      driver_name: body.driverName,
      driver_phone: body.driverPhone,
      status: body.status,
      eta_minutes: body.etaMinutes,
      current_latitude: body.currentLatitude,
      current_longitude: body.currentLongitude
    };

    Object.keys(payload).forEach((key) => {
      if (payload[key] === undefined) delete payload[key];
    });

    const { data, error } = await supabaseAdmin
      .from("ambulances")
      .update(payload)
      .eq("id", ambulanceId)
      .eq("hospital_id", hospitalId)
      .select("*")
      .single();

    if (error) throw new HttpError(500, error.message);
    emitHospitalEvent(hospitalId, "ambulance:updated", data);
    res.json(data);
  } catch (error) {
    next(error);
  }
};
