import { z } from "zod";
import { supabaseAdmin } from "../config/supabase.js";
import { HttpError } from "../utils/httpError.js";
import { assertVerifiedOtpSession } from "../services/otpService.js";
import { allocateEmergencyRequest, approveRequest, rejectAndReallocate } from "../services/allocationEngine.js";

const createRequestSchema = z.object({
  patientName: z.string().min(2),
  patientPhone: z.string().min(10),
  requestType: z.enum(["ICU_BED", "NORMAL_BED", "VENTILATOR", "AMBULANCE", "EMERGENCY_DOCTOR"]),
  priorityLevel: z.enum(["HIGH", "MEDIUM", "LOW"]).default("MEDIUM"),
  patientLatitude: z.coerce.number(),
  patientLongitude: z.coerce.number(),
  symptoms: z.string().optional(),
  otpSessionToken: z.string().min(8)
});

export const createEmergencyRequest = async (req, res, next) => {
  try {
    const body = createRequestSchema.parse(req.body);

    await assertVerifiedOtpSession({ phone: body.patientPhone, token: body.otpSessionToken });

    const { data, error } = await supabaseAdmin
      .from("emergency_requests")
      .insert({
        patient_name: body.patientName,
        patient_phone: body.patientPhone,
        request_type: body.requestType,
        priority_level: body.priorityLevel,
        patient_latitude: body.patientLatitude,
        patient_longitude: body.patientLongitude,
        symptoms: body.symptoms,
        status: "NEW"
      })
      .select("id, status")
      .single();

    if (error || !data) {
      throw new HttpError(500, `Failed to create emergency request: ${error?.message ?? "unknown"}`);
    }

    const allocationResult = await allocateEmergencyRequest(data.id);

    res.status(201).json({
      requestId: data.id,
      status: allocationResult.allocated ? "PENDING_HOSPITAL_DECISION" : "UNFULFILLED",
      allocation: allocationResult
    });
  } catch (error) {
    next(error);
  }
};

export const getEmergencyQueue = async (req, res, next) => {
  try {
    const hospitalId = req.user.role === "HOSPITAL" ? req.user.hospitalId : undefined;

    let query = supabaseAdmin
      .from("emergency_requests")
      .select("id, patient_name, request_type, priority_level, status, assigned_hospital_id, created_at, rejection_deadline_at")
      .order("created_at", { ascending: false })
      .limit(100);

    if (hospitalId) {
      query = query.eq("assigned_hospital_id", hospitalId);
    }

    const { data, error } = await query;
    if (error) throw new HttpError(500, error.message);

    res.json(data);
  } catch (error) {
    next(error);
  }
};

const decisionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().optional()
});

export const decideEmergencyRequest = async (req, res, next) => {
  try {
    const { requestId } = req.params;
    const body = decisionSchema.parse(req.body);
    const hospitalId = req.user.hospitalId;

    if (!hospitalId) {
      throw new HttpError(403, "Hospital context missing in token");
    }

    if (body.action === "APPROVE") {
      await approveRequest({ requestId, hospitalId });
      return res.json({ approved: true });
    }

    const result = await rejectAndReallocate({ requestId, hospitalId, reason: body.reason });
    return res.json({ rejected: true, nextAllocation: result });
  } catch (error) {
    next(error);
  }
};
