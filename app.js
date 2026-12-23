import {
  sum, daysLeft, todayPlan, forecast, percent, usedToday, learnPace,
} from './planner.js';
import {
  loadTasks, saveTasks, loadFree, saveFree, loadTimer, saveTimer,
} from './storage.js';

const $ = id => document.getElementById(id);
const make = (tag, props) => Object.assign(document.createElement(tag), props);

// Date as YYYY-MM-DD in local time.
function isoDay(d) {
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function day(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return isoDay(d);
}

// 1.5 -> "1 h 30 min"
function time(hours) {
  const minutes = Math.round(hours * 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h} h`, (m || !h) && `${m} min`].filter(Boolean).join(' ');
}

let tasks = loadTasks();
let timer = loadTimer();
$('free').value = loadFree();

function update() {
  saveTasks(tasks);
  saveTimer(timer);
  show();
}

function button(text, fn) {
  const b = make('button', { textContent: text, type: 'button' });
  b.onclick = async () => { await fn(); update(); };
  return b;
}

// Ask for hours. Returns a number, null ("Not sure") or undefined (cancelled).
function ask(text, hours, canBeUnsure) {
  const box = $('ask');
  $('askText').textContent = text;
  $('askHours').value = hours > 0 ? Math.round(hours * 100) / 100 : '';
  $('askUnsure').hidden = !canBeUnsure;
  box.returnValue = '';
  box.showModal();
  return new Promise(resolve => {
    box.onclose = () => resolve({
      save: Number($('askHours').value), unsure: null,
    }[box.returnValue]);
  });
}

function log(task, hours, date = day()) {
  task.log[date] = Math.max((task.log[date] || 0) + hours, 0);
}

const elapsed = () => (Date.now() - timer.start) / 36e5;

// Stop the timer and save the time. Returns false if the user cancelled.
async function stopTimer() {
  if (!timer) return true;
  let hours = elapsed();
  if (hours > 4) { // probably forgotten
    hours = await ask(
      `The timer ran for ${time(hours)}. How many hours did you really work?`, 0, false);
    if (hours === undefined) return false;
  }
  const task = tasks.find(t => t.id === timer.id);
  if (task) log(task, hours, isoDay(new Date(timer.start)));
  timer = null;
  return true;
}

async function startTimer(task) {
  if (await stopTimer()) timer = { id: task.id, start: Date.now() };
}

async function finish(task) {
  if (timer?.id === task.id && !await stopTimer()) return;
  const actual = await ask(
    `How many hours did "${task.name}" really take?`, sum(task.log), true);
  if (actual === undefined) return;
  task.finished = true;
  task.actual = actual;
}

function remove(task) {
  if (timer?.id === task.id) timer = null;
  tasks = tasks.filter(t => t !== task);
}

function card(type, title, text, buttons) {
  const li = make('li', { className: type });
  const actions = make('div', { className: 'actions' });
  actions.append(...buttons);
  li.append(
    make('strong', { textContent: title }), make('span', { textContent: text }), actions);
  return li;
}

function openCard(t, chance, today) {
  let type = 'done';
  let status = '⌛ Deadline reached';
  if (daysLeft(t.date, today) > 0) {
    const p = percent(chance);
    type = p >= 80 ? 'ok' : p >= 50 ? 'warn' : 'risk';
    status = `${p}% chance`;
  }
  const running = timer?.id === t.id;
  const clock = running ? button('Stop', stopTimer) : button('Start', () => startTimer(t));
  if (running) {
    clock.id = 'clock';
    clock.className = 'running';
  }
  return card(
    type, `${status} · ${t.name}`,
    `Due ${t.date} · ${time(sum(t.log))} done · your guess ${time(t.hours)}`,
    [
      clock,
      button('+0.5 h', () => log(t, 0.5)),
      button('−0.5 h', () => log(t, -0.5)),
      button('Finished', () => finish(t)),
      button('Delete', () => remove(t)),
    ]);
}

function finishedCard(t) {
  const result = t.actual > 0 ? `took ${time(t.actual)}` : 'real time unknown';
  return card('done', t.name, `Your guess ${time(t.hours)} · ${result}`, [
    button('Reopen', () => { t.finished = false; delete t.actual; }),
    button('Delete', () => remove(t)),
  ]);
}

function showClock() {
  if (timer && $('clock')) {
    const s = Math.floor((Date.now() - timer.start) / 1000);
    const pad = n => String(n).padStart(2, '0');
    $('clock').textContent =
      `Stop ${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
  }
}

function show() {
  const today = day();
  const free = Number($('free').value);
  const pace = learnPace(tasks);
  const result = forecast(tasks, today, free, pace);
  const empty = text => [make('li', { className: 'empty', textContent: text })];
  $('date').min = day(1);

  $('overall').textContent =
    result.overall === null ? '—' : `${percent(result.overall)}%`;
  const ratio = pace.ratio.toFixed(2);
  $('pace').textContent = pace.count
    ? `Expects tasks to take ${ratio}× your guess, learned from ${pace.count} finished ${pace.count === 1 ? "task" : "tasks"}.`
    : `Expects tasks to take ${ratio}× your guess. This is an assumption: finish tasks to teach the app your real pace.`;

  const plan = todayPlan(tasks, today, free, pace)
    .map(p => make('li', { textContent: `${p.name}: ${time(p.hours)}` }));
  const nothing = usedToday(tasks, today) >= free && free > 0
    ? 'Your free hours for today are used.'
    : 'Nothing planned yet.';
  $('today').replaceChildren(...(plan.length ? plan : empty(nothing)));

  const open = tasks.filter(t => !t.finished)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(t => openCard(t, result.tasks[t.id], today));
  $('list').replaceChildren(
    ...(open.length ? open : empty('No tasks yet. Add your first one.')));

  const finished = tasks.filter(t => t.finished).map(finishedCard);
  $('finishedBox').hidden = !finished.length;
  $('finishedTitle').textContent = `Finished (${finished.length})`;
  $('finished').replaceChildren(...finished);
  showClock();
}

$('form').onsubmit = e => {
  e.preventDefault();
  const task = {
    id: crypto.randomUUID(), name: $('name').value.trim(), date: $('date').value,
    hours: Number($('hours').value), log: {}, finished: false,
  };
  if (!task.name || task.date < day(1)) return;
  tasks.push(task);
  update();
  e.target.reset();
};
$('free').oninput = () => { saveFree(Number($('free').value)); show(); };
document.onvisibilitychange = () => { if (!document.hidden) show(); }; // maybe a new day
setInterval(showClock, 1000);
update();
