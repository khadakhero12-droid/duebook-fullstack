import { useEffect, useState } from 'react';
import { api } from './api.js';

const byDue = (a, b) => a.dueDate.localeCompare(b.dueDate) || a.id - b.id;

function TaskForm({ task, label, onSave, onCancel }) {
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const form = e.target;
    setBusy(true);
    const ok = await onSave(Object.fromEntries(new FormData(form)));
    setBusy(false);
    if (ok && !task) form.reset(); // keep input if the save failed
  }
  return (
    <form onSubmit={submit}>
      <label>Title<input name="title" required pattern=".*\S.*" maxLength="120" defaultValue={task?.title} /></label>
      <label>Description<textarea name="description" maxLength="2000" defaultValue={task?.description} /></label>
      <label>Due date<input name="dueDate" type="date" required defaultValue={task?.dueDate} /></label>
      <div className="row">
        <button disabled={busy}>{busy ? 'Saving…' : label}</button>
        {onCancel && <button type="button" className="link" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

function Task({ task, update, remove }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (fn) => { setBusy(true); await fn(); setBusy(false); };
  if (editing) return (
    <li className="card"><TaskForm task={task} label="Save changes" onCancel={() => setEditing(false)}
      onSave={async (v) => { const ok = await update(task.id, v); if (ok) setEditing(false); return ok; }} /></li>
  );
  return (
    <li className={task.isCompleted ? 'card done' : 'card'}>
      <time dateTime={task.dueDate}>Due {new Date(`${task.dueDate}T00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' })}</time>
      <h2>{task.title}</h2>
      <p>{task.description}</p>
      <label className="check"><input type="checkbox" checked={task.isCompleted} disabled={busy}
        onChange={(e) => run(() => update(task.id, { isCompleted: e.target.checked }))} />Completed</label>
      <div className="row">
        <button className="link" disabled={busy} onClick={() => setEditing(true)}>Edit</button>
        <button className="link danger" disabled={busy} onClick={() => run(() => remove(task.id))}>Delete</button>
      </div>
    </li>
  );
}

export default function Dashboard({ email, logout, notify }) {
  const [tasks, setTasks] = useState([]);
  const [status, setStatus] = useState('loading');
  async function load() {
    setStatus('loading');
    try { setTasks(await api('/tasks')); setStatus('ready'); }
    catch (e) { notify(e.message); setStatus('error'); }
  }
  useEffect(() => { load(); }, []);

  // Local state changes only after the server confirms.
  const attempt = async (fn) => {
    try { await fn(); notify(''); return true; } catch (e) { notify(e.message); return false; }
  };
  const create = (v) => attempt(async () => {
    const t = await api('/tasks', 'POST', v);
    setTasks((all) => [...all, t].sort(byDue));
  });
  const update = (id, v) => attempt(async () => {
    const t = await api(`/tasks/${id}`, 'PATCH', v);
    setTasks((all) => all.map((x) => (x.id === id ? t : x)).sort(byDue));
  });
  const remove = (id) => attempt(async () => {
    await api(`/tasks/${id}`, 'DELETE');
    setTasks((all) => all.filter((x) => x.id !== id));
  });

  return (
    <main>
      <header><h1>Duebook</h1><span>{email}</span><button className="link" onClick={logout}>Log out</button></header>
      <div className="layout">
        <section aria-label="Add a task">{status === 'ready' && <TaskForm label="Add task" onSave={create} />}</section>
        <section aria-label="Tasks" aria-busy={status === 'loading'}>
          {status === 'error' && <button onClick={load}>Reload tasks</button>}
          {status === 'ready' && !tasks.length && <p>No tasks yet. Add your first one with the form.</p>}
          <ul>
            {status === 'loading' && [1, 2, 3, 4].map((n) => <li key={n} className="card skeleton" aria-hidden="true" />)}
            {status === 'ready' && tasks.map((t) => <Task key={t.id} task={t} update={update} remove={remove} />)}
          </ul>
        </section>
      </div>
    </main>
  );
}
