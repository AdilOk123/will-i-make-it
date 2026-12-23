import {
  sum, daysLeft, todayPlan, forecast, percent, usedToday, learnPace,
} from './planner.js';
import {
  loadTasks, saveTasks, loadFree, saveFree, loadTimer, saveTimer, loadGroup, saveGroup,
} from './storage.js';
import { createGroup, getGroup, shareTask, unshareTask, sendResult } from './group.js';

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
let group = loadGroup();
$('free').value = loadFree();

function update() {
  saveTasks(tasks);
  saveTimer(timer);
  saveGroup(group);
  show();
}

const message = text => { $('groupMessage').textContent = text; };

// Run a group action and show its error, if any.
async function online(fn) {
  message('');
  try { await fn(); } catch (e) { message(e.message); }
  update();
}

const inGroup = t => group && t.group?.code === group.code;

// Send my results, then load the group's results.
async function sync() {
  if (!group) return;
  const { code } = group;
  for (const t of tasks.filter(inGroup)) await sendResult(t);
  const fresh = await getGroup(code);
  if (group?.code !== code) return; // left the group while waiting
  group = fresh;
  for (const t of tasks.filter(inGroup)) {
    const shared = group.tasks.find(g => g.id === t.group.id);
    t.group = shared
      ? { code, id: shared.id, count: shared.count, actual: shared.actual, guess: shared.guess }
      : undefined; // removed from the group
  }
}

async function join(code) {
  group = await getGroup(code.trim().toUpperCase());
  await sync();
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
  if (inGroup(task)) online(sync);
}

function reopen(task) {
  task.finished = false;
  delete task.actual;
  if (inGroup(task)) online(sync);
}

async function share(task) {
  await online(async () => {
    const { id } = await shareTask(group.code, task);
    task.group = { code: group.code, id };
    await sync();
  });
}

// Copy a group task into my own plan.
async function take(shared) {
  const guess = await ask(`How many hours do you think "${shared.name}" needs?`, 0, false);
  if (guess === undefined) return;
  tasks.push({
    id: crypto.randomUUID(), name: shared.name, date: shared.date, hours: guess,
    log: {}, finished: false,
    group: {
      code: group.code, id: shared.id, count: shared.count,
      actual: shared.actual, guess: shared.guess,
    },
  });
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

const groupHours = g => g.actual
  ? `${g.count} classmates guessed ${time(g.guess)}, it took ${time(g.actual)}`
  : `${g.count || 0} of 3 reports needed for group results`;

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
    `Due ${t.date} · ${time(sum(t.log))} done · your guess ${time(t.hours)}`
      + (inGroup(t) ? ` · ${groupHours(t.group)}` : ''),
    [
      clock,
      button('+0.5 h', () => log(t, 0.5)),
      button('−0.5 h', () => log(t, -0.5)),
      button('Finished', () => finish(t)),
      ...(group && !inGroup(t) ? [button('Share', () => share(t))] : []),
      button('Delete', () => remove(t)),
    ]);
}

function groupCard(g) {
  const mine = tasks.some(t => inGroup(t) && t.group.id === g.id);
  return card('done', g.name, `Due ${g.date} · ${groupHours(g)}`, [
    ...(!mine && daysLeft(g.date, day()) > 0 ? [button('Add to my plan', () => take(g))] : []),
    ...(g.own ? [button('Remove from group', () => online(async () => {
      await unshareTask(group.code, g.id);
      await sync();
    }))] : []),
  ]);
}

function showGroup() {
  $('noGroup').hidden = !!group;
  $('inGroup').hidden = !group;
  if (!group) return;
  $('groupTitle').textContent = `${group.name} · code ${group.code}`;
  const cards = group.tasks.map(groupCard);
  $('groupTasks').replaceChildren(...(cards.length ? cards : [make('li', {
    className: 'empty', textContent: 'No shared tasks yet. Press Share on one of yours.',
  })]));
}

function finishedCard(t) {
  const result = t.actual > 0 ? `took ${time(t.actual)}` : 'real time unknown';
  return card('done', t.name, `Your guess ${time(t.hours)} · ${result}`, [
    button('Reopen', () => reopen(t)),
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
  showGroup();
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

$('create').onsubmit = e => {
  e.preventDefault();
  online(async () => {
    group = { ...await createGroup($('groupName').value), tasks: [] };
    e.target.reset();
  });
};
$('join').onsubmit = e => {
  e.preventDefault();
  online(async () => { await join($('code').value); e.target.reset(); });
};
$('invite').onclick = async () => {
  const link = `${location.origin}${location.pathname}?join=${group.code}`;
  try {
    await navigator.clipboard.writeText(link);
    message('Link copied. Send it to your classmates.');
  } catch {
    message(link);
  }
};
$('leave').onclick = () => {
  if (!confirm(`Leave "${group.name}"? Your own tasks stay. Code to return: ${group.code}`)) return;
  group = null;
  message('');
  update();
};

// Invite link: ?join=CODE
async function start() {
  const code = new URLSearchParams(location.search).get('join');
  if (code) {
    history.replaceState(null, '', location.pathname);
    if (code.toUpperCase() !== group?.code
      && (!group || confirm(`Leave "${group.name}" and join the new group?`))) {
      return online(() => join(code));
    }
  }
  return online(sync);
}

document.onvisibilitychange = () => {
  if (!document.hidden) online(sync); // maybe a new day or new group results
};
setInterval(showClock, 1000);
update();
start();
