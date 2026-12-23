import { useEffect, useState } from 'react';
import { api, setToken, setExpiredHandler } from './api.js';
import Dashboard from './Dashboard.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [notice, setNotice] = useState('');
  const [hash, setHash] = useState(location.hash);
  const logout = (message = '') => { setToken(null); setUser(null); setNotice(message); };

  useEffect(() => {
    const sync = () => setHash(location.hash);
    addEventListener('hashchange', sync);
    setExpiredHandler(() => logout('Your session has ended. Log in again.'));
    return () => removeEventListener('hashchange', sync);
  }, []);
  // Route guard: no user means login; a user means dashboard.
  useEffect(() => {
    const target = user ? '#/dashboard' : '#/login';
    if (hash !== target) location.replace(target);
  }, [user, hash]);

  return (<>
    {notice && <div className="notice" role="alert">{notice}<button onClick={() => setNotice('')}>Dismiss</button></div>}
    {user ? <Dashboard email={user} logout={() => logout()} notify={setNotice} />
          : <Auth onLogin={(s) => { setToken(s.token); setUser(s.email); setNotice(''); }} notify={setNotice} />}
  </>);
}

function Auth({ onLogin, notify }) {
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try { onLogin(await api(`/auth/${signup ? 'signup' : 'login'}`, 'POST', Object.fromEntries(new FormData(e.target)))); }
    catch (err) { notify(err.message); setBusy(false); }
  }
  return (
    <main className="auth">
      <h1>Duebook</h1>
      <form onSubmit={submit}>
        <label>Email<input name="email" type="email" required autoComplete="email" /></label>
        <label>Password<input name="password" type="password" required minLength="8" maxLength="72"
          autoComplete={signup ? 'new-password' : 'current-password'} /></label>
        <button disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Log in'}</button>
      </form>
      <button className="link" onClick={() => setSignup(!signup)}>{signup ? 'I already have an account' : 'Create a new account'}</button>
    </main>
  );
}
