const API_BASE = import.meta.env.DEV ? "http://localhost:3001/api" : "/api";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options,
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `API error ${res.status}`);
  }

  return res.json();
}

export const api = {
  // Status
  getStatus: () => request("/status"),
  getStats: () => request("/stats"),

  // Signals
  getSignals: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/signals${qs ? `?${qs}` : ""}`);
  },
  getSignal: (id) => request(`/signals/${id}`),
  addSignal: (data) => request("/signals", { method: "POST", body: JSON.stringify(data) }),
  deleteSignal: (id) => request(`/signals/${id}`, { method: "DELETE" }),

  // Classification
  classifySignal: (id) => request(`/signals/${id}/classify`, { method: "POST" }),
  classifyAll: () => request("/classify-all", { method: "POST" }),

  // EDMs
  generateEdm: (signalId) => request(`/signals/${signalId}/generate-edm`, { method: "POST" }),
  getEdms: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/edms${qs ? `?${qs}` : ""}`);
  },
  getEdm: (id) => request(`/edms/${id}`),
  updateEdm: (id, data) => request(`/edms/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  // Campaigns
  approveEdm: (id, schedule = "now") =>
    request(`/edms/${id}/approve`, { method: "POST", body: JSON.stringify({ schedule }) }),
  rejectEdm: (id) => request(`/edms/${id}/reject`, { method: "POST" }),
  getCampaignLog: () => request("/campaign-log"),

  // Polling
  pollReddit: () => request("/poll/reddit", { method: "POST" }),
  pollGoogleAlerts: () => request("/poll/google-alerts", { method: "POST" }),
  pollBrand24: () => request("/poll/brand24", { method: "POST" }),
  pollAll: () => request("/poll/all", { method: "POST" }),

  // Settings
  getSettings: () => request("/settings"),
  updateSetting: (key, value) =>
    request(`/settings/${key}`, { method: "PUT", body: JSON.stringify({ value }) }),
};

export default api;
