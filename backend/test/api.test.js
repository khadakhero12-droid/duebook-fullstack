import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

test('auth, CRUD, validation and ownership', async (t) => {
  const server = createApp({ secret: 'x'.repeat(40), dbFile: ':memory:' }).listen(0);
  t.after(() => server.close());
  const call = async (method, path, body, token) => {
    const r = await fetch(`http://localhost:${server.address().port}/api${path}`, {
      method, body: body && JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) } });
    return { status: r.status, data: r.status === 204 ? null : await r.json() };
  };
  const signup = async (email) => (await call('POST', '/auth/signup', { email, password: 'password123' })).data.token;
  const a = await signup('a@x.com'), b = await signup('b@x.com');
  assert.equal((await call('GET', '/tasks')).status, 401);
  assert.equal((await call('POST', '/tasks', { title: '', dueDate: '2027-01-01' }, a)).status, 400);
  assert.equal((await call('POST', '/tasks', { title: 'A', dueDate: '2027-02-30' }, a)).status, 400);
  const made = await call('POST', '/tasks', { title: 'A', description: 'd', dueDate: '2027-01-01' }, a);
  assert.equal(made.status, 201);
  const url = `/tasks/${made.data.id}`;
  assert.equal((await call('PATCH', url, { isCompleted: true }, b)).status, 404);
  assert.equal((await call('PATCH', url, { isCompleted: true }, a)).data.isCompleted, true);
  assert.equal((await call('DELETE', url, null, a)).status, 204);
  assert.deepEqual((await call('GET', '/tasks', null, a)).data, []);
});
