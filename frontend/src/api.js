let token = null; // memory only: never written to browser storage
let onExpired = () => {};
export const setToken = (t) => { token = t; };
export const setExpiredHandler = (fn) => { onExpired = fn; };

export async function api(path, method = 'GET', body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    });
  } catch { throw new Error('Cannot reach the server. Check your connection and try again.'); }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (res.status === 401 && token) onExpired();
  if (!res.ok || !data) throw new Error(data?.error || 'The server is unavailable. Try again.');
  return data;
}
