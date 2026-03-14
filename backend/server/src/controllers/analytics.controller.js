import { supabaseAdmin } from "../config/supabase.js";
import { HttpError } from "../utils/httpError.js";

export const getAdminMetrics = async (req, res, next) => {
  try {
    const [requests, hospitals, ambulances] = await Promise.all([
      supabaseAdmin.from("emergency_requests").select("status", { count: "exact" }),
      supabaseAdmin.from("hospitals").select("id, is_active", { count: "exact" }),
      supabaseAdmin.from("ambulances").select("status", { count: "exact" })
    ]);

    if (requests.error || hospitals.error || ambulances.error) {
      throw new HttpError(500, "Failed to build admin metrics");
    }

    res.json({
      requestCount: requests.count ?? 0,
      hospitalCount: hospitals.count ?? 0,
      ambulanceCount: ambulances.count ?? 0,
      activeHospitalCount: (hospitals.data ?? []).filter((h) => h.is_active).length
    });
  } catch (error) {
    next(error);
  }
};

export const getHospitalMetrics = async (req, res, next) => {
  try {
    const hospitalId = req.user.hospitalId;

    const [resources, requests] = await Promise.all([
      supabaseAdmin
        .from("hospital_resources")
        .select("resource_type, total_count, available_count, reserved_count")
        .eq("hospital_id", hospitalId),
      supabaseAdmin
        .from("emergency_requests")
        .select("status, id", { count: "exact" })
        .eq("assigned_hospital_id", hospitalId)
    ]);

    if (resources.error || requests.error) {
      throw new HttpError(500, "Failed to build hospital metrics");
    }

    const occupancy = (resources.data ?? []).map((item) => {
      const inUse = Math.max(0, item.total_count - item.available_count);
      const occupancyRate = item.total_count > 0 ? Number(((inUse / item.total_count) * 100).toFixed(2)) : 0;
      return {
        resourceType: item.resource_type,
        occupancyRate,
        reserved: item.reserved_count
      };
    });

    res.json({
      requestCount: requests.count ?? 0,
      occupancy
    });
  } catch (error) {
    next(error);
  }
};
