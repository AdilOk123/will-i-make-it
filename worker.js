// Server for study groups. Cloudflare serves the website files itself;
// this code only answers /api/... requests.

const MIN_REPORTS = 3; // fewer reports could reveal one person's hours
const MAX_TASKS = 200;
const MAX_REPORTS = 300;
// 32 characters without look-alikes (no 0, O, 1, I).
const LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

const TABLES = [
  `CREATE TABLE IF NOT EXISTS groups (
    code TEXT PRIMARY KEY, name TEXT NOT NULL, created TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY, code TEXT NOT NULL REFERENCES groups(code),
    name TEXT NOT NULL, date TEXT NOT NULL, creator TEXT NOT NULL)`,
  'CREATE INDEX IF NOT EXISTS tasks_by_group ON tasks(code)',
  // One report per member and task. "member" is a random id, never sent to others.
  `CREATE TABLE IF NOT EXISTS reports (
    task TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE, member TEXT NOT NULL,
    guess REAL NOT NULL, actual REAL NOT NULL, PRIMARY KEY (task, member))`,
];
let ready; // create the tables once per server start

class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function text(value, max, field) {
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s || s.length > max) throw new Problem(400, `${field} must have 1-${max} characters.`);
  return s;
}
function hours(value) {
  if (typeof value !== 'number' || !(value >= 0.1 && value <= 500)) {
    throw new Problem(400, 'Hours must be between 0.1 and 500.');
  }
  return value;
}
function date(value) {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(value) : NaN;
  if (Number.isNaN(time)) throw new Problem(400, 'Wrong date.');
  return value;
}
async function body(request) {
  const raw = await request.text();
  if (raw.length > 2000) throw new Problem(413, 'Too much data.');
  try {
    const data = JSON.parse(raw);
    if (data && typeof data === 'object') return data;
  } catch { /* handled below */ }
  throw new Problem(400, 'Wrong data.');
}

const newCode = () => [...crypto.getRandomValues(new Uint8Array(8))]
  .map(n => LETTERS[n % 32]).join('');

function median(numbers) {
  const s = [...numbers].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

async function createGroup(db, request) {
  const name = text((await body(request)).name, 60, 'Group name');
  const code = newCode();
  await db.prepare('INSERT INTO groups VALUES (?, ?, ?)')
    .bind(code, name, new Date().toISOString()).run();
  return { code, name };
}

async function readGroup(db, group, member) {
  const [tasks, reports] = await db.batch([
    db.prepare('SELECT id, name, date, creator FROM tasks WHERE code = ? ORDER BY date, name')
      .bind(group.code),
    db.prepare(`SELECT task, guess, actual FROM reports
      WHERE task IN (SELECT id FROM tasks WHERE code = ?)`).bind(group.code),
  ]);
  return {
    code: group.code,
    name: group.name,
    tasks: tasks.results.map(t => {
      const mine = reports.results.filter(r => r.task === t.id);
      const enough = mine.length >= MIN_REPORTS;
      return {
        id: t.id, name: t.name, date: t.date,
        own: t.creator === member,
        count: mine.length,
        guess: enough ? median(mine.map(r => r.guess)) : null,
        actual: enough ? median(mine.map(r => r.actual)) : null,
      };
    }),
  };
}

async function addTask(db, group, member, request) {
  const data = await body(request);
  const task = {
    id: crypto.randomUUID(), name: text(data.name, 80, 'Task name'), date: date(data.date),
  };
  const count = await db.prepare('SELECT COUNT(*) FROM tasks WHERE code = ?')
    .bind(group.code).first('COUNT(*)');
  if (count >= MAX_TASKS) throw new Problem(409, 'This group has too many tasks.');
  await db.prepare('INSERT INTO tasks VALUES (?, ?, ?, ?, ?)')
    .bind(task.id, group.code, task.name, task.date, member).run();
  return task;
}

async function removeTask(db, group, member, id) {
  const { meta } = await db.prepare(
    'DELETE FROM tasks WHERE id = ? AND code = ? AND creator = ?')
    .bind(id, group.code, member).run();
  if (!meta.changes) throw new Problem(403, 'Only the person who shared a task can remove it.');
  return {};
}

async function report(db, group, member, id, request) {
  const task = await db.prepare('SELECT id FROM tasks WHERE id = ? AND code = ?')
    .bind(id, group.code).first();
  if (!task) throw new Problem(404, 'This task is no longer in the group.');
  if (request.method === 'DELETE') {
    await db.prepare('DELETE FROM reports WHERE task = ? AND member = ?').bind(id, member).run();
    return {};
  }
  const data = await body(request);
  const values = [hours(data.guess), hours(data.actual)];
  const others = await db.prepare(
    'SELECT COUNT(*) FROM reports WHERE task = ? AND member <> ?')
    .bind(id, member).first('COUNT(*)');
  if (others >= MAX_REPORTS) throw new Problem(409, 'This task has too many reports.');
  await db.prepare(`INSERT INTO reports VALUES (?, ?, ?, ?)
    ON CONFLICT (task, member) DO UPDATE SET guess = excluded.guess, actual = excluded.actual`)
    .bind(id, member, ...values).run();
  return {};
}

async function answer(request, db) {
  // /api/groups/CODE/tasks/ID/report
  const [, api, groups, code, tasks, id, last, extra] = new URL(request.url).pathname.split('/');
  const missing = new Problem(404, 'Not found.');
  if (api !== 'api' || groups !== 'groups') throw missing;

  const member = request.headers.get('x-member') || '';
  if (!/^[0-9a-f-]{36}$/.test(member)) throw new Problem(400, 'Wrong member id.');

  ready ??= db.batch(TABLES.map(sql => db.prepare(sql)));
  try { await ready; } catch (e) { ready = undefined; throw e; }

  if (!code) {
    if (request.method === 'POST') return createGroup(db, request);
    throw missing;
  }
  const group = await db.prepare('SELECT code, name FROM groups WHERE code = ?')
    .bind(code.toUpperCase()).first();
  if (!group) throw new Problem(404, 'There is no group with this code.');

  if (!tasks && request.method === 'GET') return readGroup(db, group, member);
  if (tasks !== 'tasks') throw missing;
  if (!id && request.method === 'POST') return addTask(db, group, member, request);
  if (id && !last && request.method === 'DELETE') return removeTask(db, group, member, id);
  if (id && last === 'report' && !extra && ['PUT', 'DELETE'].includes(request.method)) {
    return report(db, group, member, id, request);
  }
  throw missing;
}

export default {
  async fetch(request, env) {
    const headers = { 'cache-control': 'no-store' };
    try {
      return Response.json(await answer(request, env.DB), { headers });
    } catch (e) {
      if (!(e instanceof Problem)) console.error(e);
      const known = e instanceof Problem;
      return Response.json(
        { error: known ? e.message : 'Something went wrong on the server.' },
        { status: known ? e.status : 500, headers });
    }
  },
};
