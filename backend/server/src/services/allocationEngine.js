import dayjs from "dayjs";
import { getDistance } from "geolib";
import { supabaseAdmin } from "../config/supabase.js";
import { HttpError } from "../utils/httpError.js";
import { emitAdminEvent, emitHospitalEvent } from "./realtimeService.js";

const allocationTimers = new Map();

const SCORE_WEIGHTS = {
  distance: 0.6,
  load: 0.2,
  reliability: 0.2
};

const RESOURCE_TYPE_TO_COLUMN = {
  ICU_BED: "icu_beds",
  NORMAL_BED: "normal_beds",
  VENTILATOR: "ventilators",
  AMBULANCE: "ambulances",
  EMERGENCY_DOCTOR: "emergency_doctors"
};

const normalize = (value, min, max) => {
  if (max === min) return 0;
  return (value - min) / (max - min);
};

const fetchScoredHospitals = async (request) => {
  const resourceColumn = RESOURCE_TYPE_TO_COLUMN[request.request_type];
  if (!resourceColumn) {
    throw new HttpError(400, "Unsupported resource type");
  }

  const { data, error } = await supabaseAdmin
    .from("hospitals")
    .select("id, name, latitude, longitude, reliability_score, current_load, is_active, resources:hospital_resources(*)")
    .eq("is_active", true);

  if (error) {
    throw new HttpError(500, `Failed to load hospitals: ${error.message}`);
  }

  const candidates = data
    .map((hospital) => {
      const resource = hospital.resources.find((item) => item.resource_type === request.request_type);
      const available = resource ? resource.available_count - resource.reserved_count : 0;
      return { hospital, available };
    })
    .filter((entry) => entry.available > 0);

  if (candidates.length === 0) return [];

  const distanceValues = candidates.map((entry) =>
    getDistance(
      { latitude: request.patient_latitude, longitude: request.patient_longitude },
      { latitude: entry.hospital.latitude, longitude: entry.hospital.longitude }
    )
  );

  const loads = candidates.map((entry) => entry.hospital.current_load ?? 0.5);
  const reliabilities = candidates.map((entry) => entry.hospital.reliability_score ?? 0.5);

  const minDistance = Math.min(...distanceValues);
  const maxDistance = Math.max(...distanceValues);
  const minLoad = Math.min(...loads);
  const maxLoad = Math.max(...loads);
  const minReliability = Math.min(...reliabilities);
  const maxReliability = Math.max(...reliabilities);

  return candidates
    .map((entry, idx) => {
      const distance = distanceValues[idx];
      const load = entry.hospital.current_load ?? 0.5;
      const reliability = entry.hospital.reliability_score ?? 0.5;

      const distanceScore = normalize(distance, minDistance, maxDistance);
      const loadScore = normalize(load, minLoad, maxLoad);
      const reliabilityScore = 1 - normalize(reliability, minReliability, maxReliability);

      const score =
        SCORE_WEIGHTS.distance * distanceScore +
        SCORE_WEIGHTS.load * loadScore +
        SCORE_WEIGHTS.reliability * reliabilityScore;

      return {
        hospitalId: entry.hospital.id,
        distanceMeters: distance,
        score,
        resourceColumn
      };
    })
    .sort((a, b) => a.score - b.score);
};

const reserveResource = async (hospitalId, resourceType) => {
  const { data, error } = await supabaseAdmin
    .from("hospital_resources")
    .select("id, available_count, reserved_count")
    .eq("hospital_id", hospitalId)
    .eq("resource_type", resourceType)
    .maybeSingle();

  if (error || !data) {
    throw new HttpError(500, "Failed to find resource inventory for reservation");
  }

  const canReserve = data.available_count - data.reserved_count > 0;
  if (!canReserve) {
    throw new HttpError(409, "No available units for temporary reservation");
  }

  const { error: updateError } = await supabaseAdmin
    .from("hospital_resources")
    .update({ reserved_count: data.reserved_count + 1 })
    .eq("id", data.id);

  if (updateError) {
    throw new HttpError(500, `Failed to reserve resource: ${updateError.message}`);
  }
};

const clearResourceReservation = async (hospitalId, resourceType) => {
  const { data, error } = await supabaseAdmin
    .from("hospital_resources")
    .select("id, reserved_count")
    .eq("hospital_id", hospitalId)
    .eq("resource_type", resourceType)
    .maybeSingle();

  if (error || !data) return;

  const nextReserved = Math.max(0, data.reserved_count - 1);
  await supabaseAdmin.from("hospital_resources").update({ reserved_count: nextReserved }).eq("id", data.id);
};

const createAllocationRecord = async (requestId, hospitalId, rank, score, distanceMeters) => {
  const { data, error } = await supabaseAdmin
    .from("request_allocations")
    .insert({
      emergency_request_id: requestId,
      hospital_id: hospitalId,
      rank,
      score,
      distance_meters: distanceMeters,
      status: "PENDING"
    })
    .select("id")
    .single();

  if (error) {
    throw new HttpError(500, `Failed to create allocation record: ${error.message}`);
  }

  return data.id;
};

const setRequestPending = async ({ requestId, hospitalId, allocationId }) => {
  const deadline = dayjs().add(30, "second").toISOString();

  const { error } = await supabaseAdmin
    .from("emergency_requests")
    .update({
      status: "PENDING_HOSPITAL_DECISION",
      assigned_hospital_id: hospitalId,
      active_allocation_id: allocationId,
      rejection_deadline_at: deadline
    })
    .eq("id", requestId);

  if (error) {
    throw new HttpError(500, `Failed to set request pending: ${error.message}`);
  }

  return deadline;
};

const autoApproveIfStillPending = async (requestId, allocationId) => {
  const { data, error } = await supabaseAdmin
    .from("emergency_requests")
    .select("id, status, assigned_hospital_id, request_type")
    .eq("id", requestId)
    .single();

  if (error || !data) return;

  if (data.status !== "PENDING_HOSPITAL_DECISION") return;

  await supabaseAdmin.from("request_allocations").update({ status: "AUTO_APPROVED" }).eq("id", allocationId);

  await supabaseAdmin
    .from("emergency_requests")
    .update({ status: "APPROVED", approved_at: dayjs().toISOString() })
    .eq("id", requestId);

  await clearResourceReservation(data.assigned_hospital_id, data.request_type);

  emitHospitalEvent(data.assigned_hospital_id, "request:auto_approved", { requestId });
  emitAdminEvent("request:auto_approved", { requestId, hospitalId: data.assigned_hospital_id });
};

export const allocateEmergencyRequest = async (requestId) => {
  const { data: request, error } = await supabaseAdmin
    .from("emergency_requests")
    .select("id, request_type, patient_latitude, patient_longitude")
    .eq("id", requestId)
    .single();

  if (error || !request) {
    throw new HttpError(404, "Emergency request not found");
  }

  const rankedHospitals = await fetchScoredHospitals(request);

  if (rankedHospitals.length === 0) {
    await supabaseAdmin
      .from("emergency_requests")
      .update({ status: "UNFULFILLED", allocation_note: "No hospitals with matching resources in current radius" })
      .eq("id", requestId);
    return { allocated: false };
  }

  const selected = rankedHospitals[0];
  await reserveResource(selected.hospitalId, request.request_type);
  const allocationId = await createAllocationRecord(requestId, selected.hospitalId, 1, selected.score, selected.distanceMeters);
  const deadline = await setRequestPending({ requestId, hospitalId: selected.hospitalId, allocationId });

  emitHospitalEvent(selected.hospitalId, "request:incoming", {
    requestId,
    deadline,
    score: selected.score,
    distanceMeters: selected.distanceMeters
  });
  emitAdminEvent("request:routed", { requestId, hospitalId: selected.hospitalId, deadline });

  const timer = setTimeout(() => autoApproveIfStillPending(requestId, allocationId), 30_000);
  allocationTimers.set(requestId, timer);

  return {
    allocated: true,
    hospitalId: selected.hospitalId,
    deadline
  };
};

export const rejectAndReallocate = async ({ requestId, hospitalId, reason }) => {
  const timer = allocationTimers.get(requestId);
  if (timer) {
    clearTimeout(timer);
    allocationTimers.delete(requestId);
  }

  const { data: request, error } = await supabaseAdmin
    .from("emergency_requests")
    .select("id, request_type, patient_latitude, patient_longitude")
    .eq("id", requestId)
    .single();

  if (error || !request) {
    throw new HttpError(404, "Request not found");
  }

  await clearResourceReservation(hospitalId, request.request_type);

  await supabaseAdmin
    .from("request_allocations")
    .update({ status: "REJECTED", rejection_reason: reason ?? "Rejected by hospital" })
    .eq("emergency_request_id", requestId)
    .eq("hospital_id", hospitalId)
    .in("status", ["PENDING", "AUTO_APPROVED"]);

  const rankedHospitals = await fetchScoredHospitals(request);
  const nextHospital = rankedHospitals.find((item) => item.hospitalId !== hospitalId);

  if (!nextHospital) {
    await supabaseAdmin
      .from("emergency_requests")
      .update({ status: "UNFULFILLED", allocation_note: "Rejected by available hospitals" })
      .eq("id", requestId);
    emitAdminEvent("request:unfulfilled", { requestId });
    return { allocated: false };
  }

  await reserveResource(nextHospital.hospitalId, request.request_type);

  const { count: allocationCount } = await supabaseAdmin
    .from("request_allocations")
    .select("id", { count: "exact", head: true })
    .eq("emergency_request_id", requestId);

  const allocationId = await createAllocationRecord(
    requestId,
    nextHospital.hospitalId,
    (allocationCount ?? 0) + 1,
    nextHospital.score,
    nextHospital.distanceMeters
  );

  const deadline = await setRequestPending({ requestId, hospitalId: nextHospital.hospitalId, allocationId });

  emitHospitalEvent(nextHospital.hospitalId, "request:incoming", {
    requestId,
    deadline,
    score: nextHospital.score,
    distanceMeters: nextHospital.distanceMeters
  });
  emitAdminEvent("request:rerouted", { requestId, hospitalId: nextHospital.hospitalId, deadline });

  const nextTimer = setTimeout(() => autoApproveIfStillPending(requestId, allocationId), 30_000);
  allocationTimers.set(requestId, nextTimer);

  return { allocated: true, hospitalId: nextHospital.hospitalId, deadline };
};

export const approveRequest = async ({ requestId, hospitalId }) => {
  const timer = allocationTimers.get(requestId);
  if (timer) {
    clearTimeout(timer);
    allocationTimers.delete(requestId);
  }

  const { error } = await supabaseAdmin
    .from("emergency_requests")
    .update({ status: "APPROVED", approved_at: dayjs().toISOString() })
    .eq("id", requestId)
    .eq("assigned_hospital_id", hospitalId);

  if (error) {
    throw new HttpError(500, `Failed to approve request: ${error.message}`);
  }

  await supabaseAdmin
    .from("request_allocations")
    .update({ status: "APPROVED" })
    .eq("emergency_request_id", requestId)
    .eq("hospital_id", hospitalId)
    .eq("status", "PENDING");

  emitHospitalEvent(hospitalId, "request:approved", { requestId });
  emitAdminEvent("request:approved", { requestId, hospitalId });
};
