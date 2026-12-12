// Set VITE_API_URL (e.g. https://my-api.onrender.com) when the UI is hosted separately from the API.
const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

async function request(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Cannot reach the dispatch server. Is it running?');
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON body */
  }
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

export const api = {
  listDrivers: () => request('/drivers?limit=20000'),
  match: (body) => request('/match', { method: 'POST', body }),
  seed: (body) => request('/drivers/seed', { method: 'POST', body }),
  resetAvailability: () => request('/drivers/reset-availability', { method: 'POST' }),
  addDriver: (body) => request('/drivers', { method: 'POST', body }),
  setAvailability: (id, available) =>
    request(`/drivers/${encodeURIComponent(id)}/availability`, { method: 'PATCH', body: { available } }),
  removeDriver: (id) => request(`/drivers/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  benchmark: () => request('/benchmark'),
};
