// Talks to the server (worker.js).
import { memberId } from './storage.js';

async function call(method, path, data) {
  let response;
  let result;
  try {
    response = await fetch(`/api/groups${path}`, {
      method,
      headers: { 'x-member': memberId(), 'content-type': 'application/json' },
      body: data && JSON.stringify(data),
    });
    result = await response.json();
  } catch {
    throw new Error('Groups are not available right now. Your own plan still works.');
  }
  if (!response.ok) {
    throw Object.assign(new Error(result.error), { status: response.status });
  }
  return result;
}

export const createGroup = name => call('POST', '', { name });
export const getGroup = code => call('GET', `/${encodeURIComponent(code)}`);
export const shareTask = (code, { name, date }) => call('POST', `/${code}/tasks`, { name, date });
export const unshareTask = (code, id) => call('DELETE', `/${code}/tasks/${id}`);

// Send the result of a finished shared task, or remove it if it was reopened.
// t.sent remembers what the server already has, so a failed request is retried later.
export async function sendResult(t) {
  const { code, id } = t.group;
  const now = t.finished && t.actual > 0
    ? JSON.stringify({ guess: t.hours, actual: t.actual }) : null;
  if (now === (t.sent ?? null)) return;
  try {
    await call(now ? 'PUT' : 'DELETE', `/${code}/tasks/${id}/report`, now && JSON.parse(now));
  } catch (e) {
    if (e.status !== 404) throw e; // 404: removed from the group, nothing to send
  }
  t.sent = now;
}
