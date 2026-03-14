const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

export const fetchAdminMetrics = async (token) => {
  const response = await fetch(`${API_URL}/analytics/admin`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) throw new Error("Failed to fetch admin metrics");
  return response.json();
};

export const fetchQueue = async (token) => {
  const response = await fetch(`${API_URL}/emergency/queue`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) throw new Error("Failed to fetch emergency queue");
  return response.json();
};

export const fetchHospitals = async (token) => {
  const response = await fetch(`${API_URL}/hospitals`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) throw new Error("Failed to fetch hospitals");
  return response.json();
};
