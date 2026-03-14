const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

const parseJson = async (response) => {
  if (response.status === 204) return null;
  return response.json();
};

export const loginHospital = async (email, password) => {
  const response = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ email, password })
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || "Login failed");
  }

  return parseJson(response);
};

const withAuth = async (path, token, options = {}) => {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || `Request failed: ${response.status}`);
  }

  return parseJson(response);
};

export const fetchOverview = (token) => withAuth("/hospital-dashboard/overview", token);

export const fetchResources = (token) => withAuth("/hospital-dashboard/resources", token);
export const upsertResource = (token, body) =>
  withAuth("/hospital-dashboard/resources", token, { method: "PUT", body: JSON.stringify(body) });

export const fetchPatients = (token) => withAuth("/hospital-dashboard/patients", token);
export const createPatient = (token, body) =>
  withAuth("/hospital-dashboard/patients", token, { method: "POST", body: JSON.stringify(body) });
export const assignPatientBed = (token, patientId, body) =>
  withAuth(`/hospital-dashboard/patients/${patientId}/assign-bed`, token, {
    method: "PATCH",
    body: JSON.stringify(body)
  });
export const dischargePatient = (token, patientId) =>
  withAuth(`/hospital-dashboard/patients/${patientId}/discharge`, token, { method: "PATCH" });

export const fetchStaff = (token) => withAuth("/hospital-dashboard/staff", token);
export const createDoctor = (token, body) =>
  withAuth("/hospital-dashboard/staff/doctors", token, { method: "POST", body: JSON.stringify(body) });
export const setDoctorAvailability = (token, doctorId, isAvailable) =>
  withAuth(`/hospital-dashboard/staff/doctors/${doctorId}/availability`, token, {
    method: "PATCH",
    body: JSON.stringify({ isAvailable })
  });
export const updateDoctor = (token, doctorId, body) =>
  withAuth(`/hospital-dashboard/staff/doctors/${doctorId}`, token, {
    method: "PATCH",
    body: JSON.stringify(body)
  });
export const deleteDoctor = (token, doctorId) =>
  withAuth(`/hospital-dashboard/staff/doctors/${doctorId}`, token, {
    method: "DELETE"
  });
export const createNurse = (token, body) =>
  withAuth("/hospital-dashboard/staff/nurses", token, { method: "POST", body: JSON.stringify(body) });
export const setNurseAvailability = (token, nurseId, isAvailable) =>
  withAuth(`/hospital-dashboard/staff/nurses/${nurseId}/availability`, token, {
    method: "PATCH",
    body: JSON.stringify({ isAvailable })
  });
export const createSchedule = (token, body) =>
  withAuth("/hospital-dashboard/staff/schedules", token, { method: "POST", body: JSON.stringify(body) });

export const fetchEquipment = (token) => withAuth("/hospital-dashboard/equipment", token);
export const upsertEquipment = (token, body) =>
  withAuth("/hospital-dashboard/equipment", token, { method: "PUT", body: JSON.stringify(body) });

export const fetchAmbulances = (token) => withAuth("/hospital-dashboard/ambulances", token);
export const createAmbulance = (token, body) =>
  withAuth("/hospital-dashboard/ambulances", token, { method: "POST", body: JSON.stringify(body) });
export const updateAmbulance = (token, ambulanceId, body) =>
  withAuth(`/hospital-dashboard/ambulances/${ambulanceId}`, token, { method: "PATCH", body: JSON.stringify(body) });

export const fetchHospitalQueue = (token) => withAuth("/emergency/queue", token);
export const decideRequest = (token, requestId, action, reason) =>
  withAuth(`/emergency/${requestId}/decision`, token, {
    method: "POST",
    body: JSON.stringify({ action, reason })
  });
