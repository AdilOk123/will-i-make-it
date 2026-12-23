const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
};
const write = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { /* private mode or full storage: keep working without saving */ }
};

// Tasks saved by the first version have no id, log or finished flag.
export const loadTasks = () => read('tasks', []).map(t => ({
  id: crypto.randomUUID(), log: {}, finished: false, ...t,
}));
export const saveTasks = tasks => write('tasks', tasks);
export const loadFree = () => read('free', 3);
export const saveFree = free => write('free', free);

// Running timer: { id, start } or null. Saved, so it survives a page reload.
export const loadTimer = () => read('timer', null);
export const saveTimer = timer => write('timer', timer);

// Study group: { code, name, tasks } or null.
export const loadGroup = () => read('group', null);
export const saveGroup = group => write('group', group);

// Random id of this browser. It lets you change your own report. No name, no e-mail.
export function memberId() {
  const id = read('member', null) || crypto.randomUUID();
  write('member', id);
  return id;
}
