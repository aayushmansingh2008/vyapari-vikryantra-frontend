const BASE = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, body, method = body === undefined ? 'GET' : 'POST') {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      credentials: 'include',
      headers: body === undefined || isForm ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Cannot reach the backend. Check Uvicorn, trusted origins and the API URL.', 0);
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const d = data.detail;
    const msg = Array.isArray(d)
      ? d.map(x => `${(x.loc || []).join('.')}: ${x.msg}`).join('; ')
      : typeof d === 'string'
        ? d
        : data.message || `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }
  return res;
}

export async function json(path, body, method) {
  const res = await request(path, body, method);
  return res.status === 204 ? null : res.json();
}

export async function download(path, body, fallback) {
  const res = await request(path, body);
  const filename =
    res.headers.get('Content-Disposition')?.match(/filename="?([^";]+)"?/i)?.[1] || fallback;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const api = {
  me: () => json('/auth/me'),
  register: body => json('/auth/register', body),
  login: body => json('/auth/login', body),
  logout: () => json('/auth/logout', undefined, 'POST'),
  dashboard: (d, p) => json('/visualization/dashboard?period=' + encodeURIComponent(p), d),
  historical: (d, p) => json('/visualization/historical?period=' + encodeURIComponent(p), d),
  performance: d => json('/visualization/performance', d),
  report: (d, p) => json('/analytics/report?period=' + encodeURIComponent(p), d),
  forecast: formData => json('/forecast/run', formData, 'POST'),
};