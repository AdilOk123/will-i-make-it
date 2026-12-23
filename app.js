const $ = id => document.getElementById(id);
let tasks = JSON.parse(localStorage.getItem('tasks') || '[]');
const save = () => localStorage.setItem('tasks', JSON.stringify(tasks));
const make = (tag, props) => Object.assign(document.createElement(tag), props);

// Local date as YYYY-MM-DD. Deadlines must be tomorrow or later.
function tomorrow() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function show() {
  tasks.sort((a, b) => a.date.localeCompare(b.date));
  const now = new Date().setHours(0, 0, 0, 0);
  const free = Number($('free').value);
  let total = 0; // hours for this task and all earlier ones
  let left = free; // free hours still unplanned today
  const today = [];

  const items = tasks.map((t, i) => {
    const days = Math.round((new Date(t.date + 'T00:00') - now) / 864e5);
    let status = '⌛ Deadline reached';
    let type = 'done';
    if (days > 0) {
      total += t.hours;
      const ok = total <= days * free;
      status = ok ? '✅ On track' : '🔥 At risk';
      type = ok ? 'ok' : 'risk';
      const h = Math.min(left, t.hours);
      if (h > 0) today.push(make('li', { textContent: `${t.name}: ${h} h` }));
      left -= h;
    }
    const li = make('li', { className: type });
    const text = make('span', { textContent: `${status}: ${t.name}, ${t.date}, ${t.hours} h` });
    const del = make('button', { textContent: 'Delete' });
    del.onclick = () => { tasks.splice(i, 1); save(); show(); };
    li.append(text, del);
    return li;
  });

  const empty = text => [make('li', { className: 'empty', textContent: text })];
  $('today').replaceChildren(...(today.length ? today : empty('Nothing planned yet.')));
  $('list').replaceChildren(...(items.length ? items : empty('No tasks yet. Add your first one.')));
}

$('form').onsubmit = e => {
  e.preventDefault();
  tasks.push({ name: $('name').value, date: $('date').value, hours: Number($('hours').value) });
  save();
  e.target.reset();
  show();
};
$('date').min = tomorrow(); // the browser blocks past dates
$('free').oninput = show;
show();
