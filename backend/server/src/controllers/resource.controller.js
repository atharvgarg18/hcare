import { z } from "zod";
import { supabaseAdmin } from "../config/supabase.js";
import { HttpError } from "../utils/httpError.js";
import { emitAdminEvent, emitHospitalEvent } from "../services/realtimeService.js";

const resourceSchema = z.object({
  resourceType: z.enum(["ICU_BED", "NORMAL_BED", "VENTILATOR", "AMBULANCE", "EMERGENCY_DOCTOR"]),
  totalCount: z.coerce.number().int().min(0),
  availableCount: z.coerce.number().int().min(0),
  isBlocked: z.boolean().optional().default(false)
});

export const upsertHospitalResource = async (req, res, next) => {
  try {
    const body = resourceSchema.parse(req.body);
    const hospitalId = req.user.hospitalId || req.params.hospitalId;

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
    emitAdminEvent("resource:updated", payload);

    res.json({ updated: true });
  } catch (error) {
    next(error);
  }
};

export const getHospitalResources = async (req, res, next) => {
  try {
    const hospitalId = req.user.hospitalId || req.params.hospitalId;

    const { data, error } = await supabaseAdmin
      .from("hospital_resources")
      .select("resource_type, total_count, available_count, reserved_count, is_blocked")
      .eq("hospital_id", hospitalId)
      .order("resource_type");

    if (error) throw new HttpError(500, error.message);

    res.json(data);
  } catch (error) {
    next(error);
  }
};
