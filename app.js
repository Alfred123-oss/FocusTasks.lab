/* app.js
   FocusTasks SID4 demo
*/

const SID4 = '0159'; // 

// createStore: returns API specified in task using closure to hide internal state
function createStore(storageKey) {
  // closure-scoped state (not accessible from outside)
  let tasks = [];

  // helper: persist the current tasks array to localStorage
  function persist() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(tasks));
    } catch (e) {
      console.error('Persist failed', e);
    }
  }

  // init: hydrate from storage if present
  (function init() {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        // ensure array shape: [{id, title, done}]
        if (Array.isArray(parsed)) {
          tasks = parsed.map(item => ({ id: String(item.id), title: String(item.title), done: !!item.done }));
        }
      } catch (e) {
        console.warn('Failed to parse stored tasks', e);
      }
    }
  }());

  // returns a deep-cloned array
  function list() {
    // deep clone via map
    return tasks.map(t => ({ id: t.id, title: t.title, done: t.done }));
  }

  // add: returns new state (cloned)
  function add(item) {
    const newItem = { id: String(item.id), title: String(item.title), done: !!item.done };
    tasks = tasks.concat([newItem]); // immutable pattern
    persist();
    return list();
  }

  // toggle: returns new state (cloned) - switches done
  function toggle(id) {
    tasks = tasks.map(t => t.id === id ? { id: t.id, title: t.title, done: !t.done } : t);
    persist();
    return list();
  }

  // remove by id
  function remove(id) {
    tasks = tasks.filter(t => t.id !== id);
    persist();
    return list();
  }

  // exposed API
  return { add, toggle, remove, list };
}

/* store creation with required exact shape name */
const store = createStore(`focustasks_${SID4}`);

/* ----------------------
   Escaping user input
   ----------------------
   We escape characters used in HTML contexts to avoid injection if innerHTML used later.
   Here we also set textContent, but escaping is still done per requirements.
*/
function escapeForHTML(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\//g, '&#x2F;');
}

/* ----------------------
   summarize (pure function)
   ----------------------
   Inputs: tasks array; returns {active, done, pct}
*/
function summarize(tasks) {
  const active = tasks.filter(t => !t.done).length;
  const done = tasks.filter(t => t.done).length;
  const total = active + done;
  const pct = total === 0 ? 0.0 : Math.round((done / total) * 1000) / 10; // 1 decimal
  return { active, done, pct };
}

/* ----------------------
   DOM helpers (no innerHTML)
   ---------------------- */
const elements = {
  app: document.getElementById('app'),
  addForm: document.getElementById('add-form'),
  input: document.getElementById('task-input'),
  error: document.getElementById('error'),
  activeList: document.getElementById('active-list'),
  doneList: document.getElementById('done-list'),
  analytics: document.getElementById('analytics')
};

// unique id generator (timestamp + random)
function makeId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/* Render functions (use map/reduce, not loops) */
function renderAll() {
  const tasks = store.list();

  // update analytics (derived purely)
  const stats = summarize(tasks);
  elements.analytics.textContent = `Active: ${stats.active} · Done: ${stats.done} · Done %: ${stats.pct.toFixed(1)}%`;

  // clear lists
  elements.activeList.innerHTML = ''; // empty container (safe: no unescaped content)
  elements.doneList.innerHTML = '';

  // partition with filter (no loops)
  const active = tasks.filter(t => !t.done);
  const done = tasks.filter(t => t.done);

  // Render items using reduce (no for/forEach)
  active.reduce((_, task) => {
    const node = makeTaskNode(task);
    elements.activeList.appendChild(node);
    return null;
  }, null);

  done.reduce((_, task) => {
    const node = makeTaskNode(task);
    elements.doneList.appendChild(node);
    return null;
  }, null);
}

function makeTaskNode(task) {
  // container
  const item = document.createElement('div');
  item.className = 'task';
  item.setAttribute('role', 'listitem');
  item.dataset.id = task.id;

  // left: checkbox + title
  const left = document.createElement('div');
  left.className = 'left';

  const chk = document.createElement('input');
  chk.type = 'checkbox';
  chk.checked = !!task.done;
  chk.setAttribute('aria-label', task.done ? 'Mark as active' : 'Mark as done');
  chk.dataset.action = 'toggle'; // used by delegated listener

  const title = document.createElement('div');
  title.className = 'title';
  // escape user-supplied title and then set textContent (both safe)
  const escaped = escapeForHTML(task.title);
  title.textContent = escaped;

  left.appendChild(chk);
  left.appendChild(title);

  // right: delete button
  const right = document.createElement('div');
  right.className = 'right';

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'btn';
  del.textContent = 'Delete';
  del.dataset.action = 'delete';

  right.appendChild(del);

  item.appendChild(left);
  item.appendChild(right);

  return item;
}

/* Validate title: reject empty or whitespace-only */
function validateTitle(v) {
  return v.trim().length > 0;
}

/* Reset error UI */
function clearError() {
  elements.error.textContent = '';
}

/* Show error */
function showError(msg) {
  elements.error.textContent = msg;
}

/* ----------------------
   Event listeners (delegation)
   ---------------------- */

/* Form submit handler - add new task
   Using the form's submit event (one listener attached to the form)
*/
elements.addForm.addEventListener('submit', function (ev) {
  ev.preventDefault();
  clearError();
  const raw = elements.input.value || '';
  if (!validateTitle(raw)) {
    showError('Please enter a non-empty task.');
    elements.input.focus();
    return;
  }
  const id = makeId();
  // add to store
  store.add({ id, title: raw, done: false });
  elements.input.value = '';
  renderAll();
  elements.input.focus();
});

/* Single delegated listener for both lists (active + done)
   Handles toggle and delete actions. This meets "single delegated listener per area".
*/
document.getElementById('lists').addEventListener('click', function (ev) {
  const action = ev.target && ev.target.dataset && ev.target.dataset.action;
  // find nearest .task container for id
  const taskNode = ev.target && ev.target.closest && ev.target.closest('.task');
  if (!action || !taskNode) return;
  const id = taskNode.dataset.id;
  if (!id) return;

  if (action === 'toggle') {
    // if click originated on checkbox itself
    store.toggle(id);
    renderAll();
  } else if (action === 'delete') {
    store.remove(id);
    renderAll();
  }
});

/* Button to clear all done tasks - delegated on its own button */
document.getElementById('reset-all').addEventListener('click', function () {
  // remove each done by using store.list() and filter
  const doneIds = store.list().filter(t => t.done).map(t => t.id);
  // use reduce to remove them immutably (no loops)
  doneIds.reduce((_, id) => {
    store.remove(id);
    return null;
  }, null);
  renderAll();
});

/* Initial render */
renderAll();

/* ----------------------
   Micro-explanatory comments required by Task 4
   ---------------------- */

/*
1) Why closure store improves testability and avoids accidental mutation:
   The createStore function keeps the `tasks` array inside its closure so external code cannot
   directly mutate it (no global `tasks` variable). This ensures all state changes go through
   the provided API (add/toggle/remove), making the store easier to unit-test and reason about.
   (See createStore initialization and persistence above.)
*/

/*
2) Escaping rationale (see escapeForHTML usage line in makeTaskNode):
   We call escapeForHTML(task.title) and then set node.textContent with that escaped string.
   Using textContent already prevents HTML execution, but escaping here documents and ensures
   safety if code changes later. This client-side escaping is sufficient for a single-user,
   client-only demo. In server-rendered or multi-user apps you must also escape/validate on the
   server and apply a strict Content Security Policy (CSP) to prevent injection from other sources.
*/
