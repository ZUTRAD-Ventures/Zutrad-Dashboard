// Small API layer for the Store screens. Every Store component talks to the
// backend through these helpers, so the base URL, the auth header and the
// "server answered with a crash page" handling live in one place.
export const API_BASE = process.env.REACT_APP_API_BASE || "http://localhost:5000";

const headers = (json = true) => ({
  ...(json ? { "Content-Type": "application/json" } : {}),
  Authorization: `Bearer ${localStorage.getItem("token")}`,
});

const parse = async (res) => {
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { message: "Server returned an unexpected response. Check the backend console." }; }
};

// Throws an Error carrying { code, status, blockers } so screens can react to specific rules.
export const api = async (path, { method = "GET", body, form } = {}) => {
  const res = await fetch(`${API_BASE}${path}`, { method, headers: headers(!form), body: form ?? (body !== undefined ? JSON.stringify(body) : undefined) });
  const data = await parse(res);
  if (!res.ok) throw Object.assign(new Error(data.message || "Request failed."), { code: data.code, status: res.status, blockers: data.blockers, data });
  return data;
};

// Downloads a file the server generates (CSV / XLSX), using the auth header.
export const downloadFile = async (path, fallbackName) => {
  const res = await fetch(`${API_BASE}${path}`, { headers: headers(false) });
  if (!res.ok) { const d = await parse(res); throw Object.assign(new Error(d.message || "Download failed."), { code: d.code, status: res.status }); }
  const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") || "")?.[1] || fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
};

export const qs = (params) => {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "" && v !== false) u.set(k, String(v));
  const s = u.toString();
  return s ? `?${s}` : "";
};

export const fetchCategories = () => api("/store/machine-categories");
export const fetchSettings = () => api("/store/settings");
export const fetchList = (params) => api(`/store/list${qs(params)}`);
