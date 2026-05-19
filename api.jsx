// ---- API client ----
// Configure where your server lives. You can override at runtime by setting
// window.__STUDYDESK_API__ in the HTML <head> before this file loads.
const API_BASE_URL =
  window.__STUDYDESK_API__ ||
  // Sensible defaults: local dev on :8000, same-origin '/api' in production
  ((location.hostname === "localhost" || location.hostname === "127.0.0.1")
    ? "http://localhost:8000"
    : `${location.origin}/api`);

const TOKEN_KEY = "studydesk.token.v1";

function getToken() { try { return localStorage.getItem(TOKEN_KEY) || null; } catch { return null; } }
function setToken(t) { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch {} }

async function api(path, opts = {}) {
  const url = API_BASE_URL.replace(/\/+$/, "") + (path.startsWith("/api") ? path : "/api" + path);
  const headers = { ...(opts.headers || {}) };
  if (opts.body) headers["Content-Type"] = "application/json";
  const t = getToken();
  if (t) headers["Authorization"] = "Bearer " + t;
  let resp;
  try {
    resp = await fetch(url, {
      method: opts.method || "GET",
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch (e) {
    throw new ApiError("Could not reach the server. Check your connection and the API URL.", 0);
  }
  let data = null;
  const text = await resp.text();
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }
  if (!resp.ok) {
    const detail = (data && data.detail) || resp.statusText || "Request failed.";
    throw new ApiError(typeof detail === "string" ? detail : JSON.stringify(detail), resp.status);
  }
  return data;
}

class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

const StudyApi = {
  baseUrl: API_BASE_URL,
  hasToken: () => !!getToken(),
  clearToken: () => setToken(null),

  // Auth
  register: (username, password) => api("/auth/register", { method: "POST", body: { username, password } }),
  login: (username, password) => api("/auth/login", { method: "POST", body: { username, password } }),
  logout: () => api("/auth/logout", { method: "POST" }),
  me: () => api("/me"),
  deleteMe: () => api("/me", { method: "DELETE" }),

  // Subjects
  listSubjects: () => api("/subjects"),
  upsertSubject: (id, data) => api("/subjects/" + encodeURIComponent(id), { method: "PUT", body: data }),
  deleteSubject: (id) => api("/subjects/" + encodeURIComponent(id), { method: "DELETE" }),

  // Progress
  getProgress: () => api("/progress"),
  putProgress: (subjectId, data) => api("/progress/" + encodeURIComponent(subjectId), { method: "PUT", body: data }),

  // Utilities
  getUtilities: () => api("/utilities"),
  putUtilities: (data) => api("/utilities", { method: "PUT", body: data }),

  // Library
  listLibrary: () => api("/library"),
  publish: (payload) => api("/library", { method: "POST", body: payload }),
  updateLibrary: (id, payload) => api("/library/" + encodeURIComponent(id), { method: "PUT", body: payload }),
  deleteLibrary: (id) => api("/library/" + encodeURIComponent(id), { method: "DELETE" }),
  rate: (id, stars, comment) => api(`/library/${encodeURIComponent(id)}/rate`, { method: "POST", body: { stars, comment } }),
  removeRating: (id) => api(`/library/${encodeURIComponent(id)}/rate`, { method: "DELETE" }),
  verify: (id) => api(`/library/${encodeURIComponent(id)}/verify`, { method: "POST" }),
  unverify: (id) => api(`/library/${encodeURIComponent(id)}/verify`, { method: "DELETE" }),

  // Admin
  listUsers: () => api("/admin/users"),
  setRole: (uid, role) => api(`/admin/users/${uid}/role`, { method: "POST", body: { role } }),
  adminDeleteUser: (uid) => api(`/admin/users/${uid}`, { method: "DELETE" }),

  // Token storage
  setSessionToken: (t) => setToken(t),
};

Object.assign(window, { StudyApi, ApiError });
