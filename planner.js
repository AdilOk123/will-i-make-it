// Pure calculations only: no screen, no storage.

// Starting assumption, used until there is real data:
// tasks take 1.3x the guess, and this varies from task to task.
export const START = { ratio: 1.3, spread: 0.35, count: 0 };
const START_WEIGHT = 3; // the assumption counts as much as 3 finished tasks
const OWN_WEIGHT = 3;   // your own estimate counts as much as 3 classmates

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

// Learn the user's pace from finished tasks (real hours / guessed hours).
// It is a weighted average of the starting assumption and the real data.
// Logarithms make "twice as long" and "twice as fast" equally strong.
export function learnPace(tasks) {
  const logs = tasks
    .filter(t => t.finished && t.actual > 0)
    .map(t => Math.log(Math.min(4, Math.max(0.25, t.actual / t.hours)))); // limit typos
  const total = START_WEIGHT + logs.length;
  const mean = logs.reduce((a, x) => a + x, START_WEIGHT * Math.log(START.ratio)) / total;
  const variance = logs.reduce(
    (a, x) => a + (x - mean) ** 2, START_WEIGHT * START.spread ** 2) / total;
  return { ratio: Math.exp(mean), spread: Math.sqrt(variance), count: logs.length };
}

// Expected real length of a task. Without classmates: your guess x your pace.
// With classmates: a weighted average of that and the group's real hours.
export function expected(t, pace) {
  const own = t.hours * pace.ratio;
  if (!t.group?.actual) return own;
  const { actual, count } = t.group;
  return Math.exp(
    (OWN_WEIGHT * Math.log(own) + count * Math.log(actual)) / (OWN_WEIGHT + count));
}

// Expected hours still needed, rounded up to half hours.
// An unfinished task always needs at least half an hour more.
export const hoursLeft = (t, pace) =>
  Math.max(0.5, Math.ceil((expected(t, pace) - sum(t.log)) * 2) / 2);

export function todayPlan(tasks, today, free, pace = START) {
  let left = Math.max(free - usedToday(tasks, today), 0);
  const plan = [];
  for (const t of active(tasks, today)) {
    const hours = Math.min(left, hoursLeft(t, pace));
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
export function forecast(tasks, today, free, pace = START, runs = 5000) {
  const list = active(tasks, today);
  const rnd = random(1);
  const normal = () =>
    Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  // Random real length. It must be longer than the work already done,
  // because the task is still unfinished.
  const typical = list.map(t => expected(t, pace));
  const realHours = (typical, done) => {
    for (let i = 0; i < 50; i++) {
      const real = typical * Math.exp(pace.spread * normal());
      if (real > done) return real;
    }
    return done * 1.1; // far over the guess: assume 10% more
  };
  const done = list.map(t => sum(t.log));
  const used = Math.min(usedToday(tasks, today), free);
  const hits = list.map(() => 0);
  let all = 0;

  for (let r = 0; r < runs; r++) {
    let need = 0;
    let ok = true;
    list.forEach((t, i) => {
      need += realHours(typical[i], done[i]) - done[i];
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
