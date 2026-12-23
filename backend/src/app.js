import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

export function createApp({ secret, dbFile = 'tasks.db', expiresIn = '1h' }) {
  if (!secret || secret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters');
  const db = new DatabaseSync(dbFile);
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY, userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL, description TEXT NOT NULL, dueDate TEXT NOT NULL, isCompleted INTEGER NOT NULL DEFAULT 0);`);

  const app = express();
  app.use(helmet({ contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } }));
  app.use(express.json({ limit: '20kb' }));

  const fail = (res, status, error) => res.status(status).json({ error });
  const session = (user) => ({ token: jwt.sign({ sub: String(user.id) }, secret, { expiresIn }), email: user.email });
  const credentials = (body) => {
    const { email, password } = body ?? {};
    if (typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email.trim()) || email.length > 254) return null;
    if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) return null;
    return { email: email.trim().toLowerCase(), password };
  };

  app.use('/api/auth', rateLimit({ windowMs: 15 * 60_000, limit: 50, message: { error: 'Too many attempts. Try again later.' } }));
  app.post('/api/auth/signup', async (req, res) => {
    const c = credentials(req.body);
    if (!c) return fail(res, 400, 'Enter a valid email and a password of 8 to 72 characters.');
    const hash = await bcrypt.hash(c.password, 12);
    try {
      const { lastInsertRowid } = db.prepare('INSERT INTO users(email,hash) VALUES(?,?)').run(c.email, hash);
      res.status(201).json(session({ id: lastInsertRowid, email: c.email }));
    } catch (e) {
      if (!String(e.message).includes('UNIQUE')) throw e;
      fail(res, 409, 'That email already has an account. Log in instead.');
    }
  });
  app.post('/api/auth/login', async (req, res) => {
    const c = credentials(req.body);
    const user = c && db.prepare('SELECT * FROM users WHERE email=?').get(c.email);
    if (!user || !(await bcrypt.compare(c.password, user.hash))) return fail(res, 401, 'Wrong email or password.');
    res.json(session(user));
  });

  const tasks = express.Router();
  tasks.use((req, res, next) => {
    try {
      const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
      req.userId = Number(jwt.verify(token, secret, { algorithms: ['HS256'] }).sub);
      next();
    } catch { fail(res, 401, 'Your session has ended. Log in again.'); }
  });

  const out = (t) => t && { id: t.id, title: t.title, description: t.description, dueDate: t.dueDate, isCompleted: !!t.isCompleted };
  const find = (req) => db.prepare('SELECT * FROM tasks WHERE id=? AND userId=?').get(Number(req.params.id) || 0, req.userId);
  const validDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
  const invalid = (t) => {
    if (typeof t.title !== 'string' || !t.title.trim() || t.title.length > 120) return 'Title is required (120 characters max).';
    if (typeof t.description !== 'string' || t.description.length > 2000) return 'Description must be 2000 characters or fewer.';
    if (typeof t.dueDate !== 'string' || !validDate(t.dueDate)) return 'Choose a valid due date.';
    if (typeof t.isCompleted !== 'boolean') return 'isCompleted must be true or false.';
  };

  tasks.get('/', (req, res) =>
    res.json(db.prepare('SELECT * FROM tasks WHERE userId=? ORDER BY dueDate, id').all(req.userId).map(out)));
  tasks.post('/', (req, res) => {
    const t = { description: '', ...req.body, isCompleted: false };
    const error = invalid(t);
    if (error) return fail(res, 400, error);
    const { lastInsertRowid: id } = db.prepare('INSERT INTO tasks(userId,title,description,dueDate) VALUES(?,?,?,?)')
      .run(req.userId, t.title.trim(), t.description.trim(), t.dueDate);
    res.status(201).json(out(db.prepare('SELECT * FROM tasks WHERE id=?').get(id)));
  });
  tasks.patch('/:id', (req, res) => {
    const old = find(req);
    if (!old) return fail(res, 404, 'Task not found.');
    const t = { ...out(old), ...req.body };
    const error = invalid(t);
    if (error) return fail(res, 400, error);
    db.prepare('UPDATE tasks SET title=?, description=?, dueDate=?, isCompleted=? WHERE id=?')
      .run(t.title.trim(), t.description.trim(), t.dueDate, Number(t.isCompleted), old.id);
    res.json(out(find(req)));
  });
  tasks.delete('/:id', (req, res) => {
    const old = find(req);
    if (!old) return fail(res, 404, 'Task not found.');
    db.prepare('DELETE FROM tasks WHERE id=?').run(old.id);
    res.status(204).end();
  });
  app.use('/api/tasks', tasks);
  app.use('/api', (req, res) => fail(res, 404, 'Endpoint not found.'));
  app.use(express.static(fileURLToPath(new URL('../../frontend/dist', import.meta.url))));
  app.use((err, req, res, next) => {
    if (!err.status) console.error(err);
    fail(res, err.status || 500, err.status ? 'Invalid request.' : 'Server error. Try again.');
  });
  return app;
}
