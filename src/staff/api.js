export async function request(action, actor, params = {}, keepalive = false) {
  const controller = new AbortController();
  const timer = keepalive ? null : setTimeout(() => controller.abort(), 15000);
  try {
    const r = await fetch('/api/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      body: JSON.stringify({ ...params, action, actor }),
      keepalive,
      signal: controller.signal,
    });
    if (!r.headers.get('Content-Type')?.includes('application/json'))
      throw new Error('Staff API unavailable. Check the server setup.');
    const data = await r.json();
    if (!r.ok) throw Object.assign(new Error(data.error || 'Request failed.'), { status: r.status });
    return data;
  } catch (e) {
    if (e.name === 'AbortError' || e instanceof TypeError)
      throw new Error('Connection lost. Check your internet and refresh.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export function values(event) {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
}

export const openTask = (t) => ['Assigned', 'In progress'].includes(t.status);
export const time = (date) =>
  new Date(date).toLocaleTimeString('en-PK', { hour: 'numeric', minute: '2-digit', second: '2-digit' });
