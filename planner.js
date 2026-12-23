// Pure calculations only: no screen, no storage.

// Assumed until the app learns from real data:
export const RATIO = 1.3;   // tasks usually take 30% longer than the guess
export const SPREAD = 0.35; // how much this varies from task to task

export const sum = log => Object.values(log).reduce((a, b) => a + b, 0);

// Whole days from today up to the deadline day (both "YYYY-MM-DD").
export const daysLeft = (date, today) =>
  Math.round((Date.parse(date) - Date.parse(today)) / 864e5);

// Unfinished tasks with a future deadline, earliest first (Earliest Deadline First).
export const active = (tasks, today) => tasks
  .filter(t => !t.finished && daysLeft(t.date, today) > 0)
  .sort((a, b) => a.date.localeCompare(b.date));

export const usedToday = (tasks, today) =>
  tasks.reduce((a, t) => a + (t.log[today] || 0), 0);

export function todayPlan(tasks, today, free) {
  let left = Math.max(free - usedToday(tasks, today), 0);
  const plan = [];
  for (const t of active(tasks, today)) {
    const hours = Math.min(left, Math.max(t.hours - sum(t.log), 0));
    if (hours > 0) plan.push({ id: t.id, name: t.name, hours });
    left -= hours;
  }
  return plan;
}

// Small seeded random generator, so the same data always gives the same result.
function random(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// Monte Carlo: play the schedule many times with random task lengths.
export function forecast(tasks, today, free, runs = 5000) {
  const list = active(tasks, today);
  const rnd = random(1);
  const normal = () =>
    Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const used = Math.min(usedToday(tasks, today), free);
  const hits = list.map(() => 0);
  let all = 0;

  for (let r = 0; r < runs; r++) {
    let need = 0;
    let ok = true;
    list.forEach((t, i) => {
      const real = t.hours * RATIO * Math.exp(SPREAD * normal());
      need += Math.max(real - sum(t.log), 0.25); // unfinished: something is left
      if (need <= daysLeft(t.date, today) * free - used) hits[i]++;
      else ok = false;
    });
    if (ok) all++;
  }
  return {
    overall: list.length ? all / runs : null,
    tasks: Object.fromEntries(list.map((t, i) => [t.id, hits[i] / runs])),
  };
}

// Never promise 0% or 100%.
export const percent = p => Math.min(99, Math.max(1, Math.round(p * 100)));
