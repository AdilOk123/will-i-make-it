import { sum, daysLeft, todayPlan, forecast, percent, usedToday } from './planner.js';
import { loadTasks, saveTasks, loadFree, saveFree } from './storage.js';

const $ = id => document.getElementById(id);
const make = (tag, props) => Object.assign(document.createElement(tag), props);

// Local date as YYYY-MM-DD.
function day(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

let tasks = loadTasks();
$('free').value = loadFree();

function change(fn) {
  fn();
  saveTasks(tasks);
  show();
}

const button = (text, fn) => {
  const b = make('button', { textContent: text, type: 'button' });
  b.onclick = () => change(fn);
  return b;
};

function log(task, hours) {
  const today = day();
  task.log[today] = Math.max((task.log[today] || 0) + hours, 0);
}

function card(t, chance, today) {
  let type = 'done';
  let status = '⌛ Deadline reached';
  if (t.finished) status = '🏁 Finished';
  else if (daysLeft(t.date, today) > 0) {
    const p = percent(chance);
    type = p >= 80 ? 'ok' : p >= 50 ? 'warn' : 'risk';
    status = `${p}% chance`;
  }
  const actions = make('div', { className: 'actions' });
  if (!t.finished) {
    actions.append(
      button('+0.5 h', () => log(t, 0.5)),
      button('−0.5 h', () => log(t, -0.5)),
      button('Finished', () => { t.finished = true; }),
    );
  } else {
    actions.append(button('Reopen', () => { t.finished = false; }));
  }
  actions.append(button('Delete', () => { tasks = tasks.filter(x => x !== t); }));

  const li = make('li', { className: type });
  li.append(
    make('strong', { textContent: `${status} · ${t.name}` }),
    make('span', { textContent: `Due ${t.date} · ${sum(t.log)} of ${t.hours} h done` }),
    actions,
  );
  return li;
}

function show() {
  const today = day();
  const free = Number($('free').value);
  const result = forecast(tasks, today, free);
  const empty = text => [make('li', { className: 'empty', textContent: text })];

  $('overall').textContent =
    result.overall === null ? '—' : `${percent(result.overall)}%`;

  const plan = todayPlan(tasks, today, free)
    .map(p => make('li', { textContent: `${p.name}: ${p.hours} h` }));
  const nothing = usedToday(tasks, today) >= free && free > 0
    ? 'Your free hours for today are used.'
    : 'Nothing planned yet.';
  $('today').replaceChildren(...(plan.length ? plan : empty(nothing)));

  const sorted = [...tasks].sort((a, b) =>
    a.finished - b.finished || a.date.localeCompare(b.date));
  const items = sorted.map(t => card(t, result.tasks[t.id], today));
  $('list').replaceChildren(
    ...(items.length ? items : empty('No tasks yet. Add your first one.')));
}

$('form').onsubmit = e => {
  e.preventDefault();
  const task = {
    id: crypto.randomUUID(), name: $('name').value.trim(), date: $('date').value,
    hours: Number($('hours').value), log: {}, finished: false,
  };
  if (!task.name || task.date < day(1)) return;
  change(() => tasks.push(task));
  e.target.reset();
};
$('free').oninput = () => { saveFree(Number($('free').value)); show(); };
$('date').min = day(1);
saveTasks(tasks);
show();
