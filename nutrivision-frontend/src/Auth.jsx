import React, { useState } from 'react';
import { Eye, EyeOff, Leaf } from 'lucide-react';

export default function Auth({ register, go, onSuccess, api }) {
  const [name, N] = useState('');
  const [email, E] = useState('');
  const [password, P] = useState('');
  const [confirm, C] = useState('');
  const [show, S] = useState(false);
  const [error, X] = useState('');
  const [busy, B] = useState(false);

  async function submit(e) {
    e.preventDefault();
    X('');
    if (register && password !== confirm) {
      X('Passwords do not match.');
      return;
    }
    if (!api) {
      X('Authentication server is not configured. You can explore the demo without an account.');
      return;
    }
    B(true);
    try {
      const baseUrl = api.replace(/\/+$/, '');
      const r = await fetch(baseUrl + '/auth/' + (register ? 'register' : 'login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(register ? { name, email, password } : { email, password }),
      });

      const text = await r.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        throw Error('Invalid server response. Make sure VITE_API_URL=http://127.0.0.1:5000/api in .env');
      }

      if (!r.ok) {
        throw Error(data.error || data.message || 'Authentication failed');
      }

      if (register) {
        go('login');
        return;
      }

      const token = data.access_token || data.token || 'session-cookie';
      onSuccess({
        name: data.user?.name || name || email.split('@')[0],
        email: data.user?.email || email,
        token,
      });
    } catch (e) {
      X(e.message);
    } finally {
      B(false);
    }
  }

  return (
    <section className="auth-wrap">
      <div className="auth-intro">
        <Leaf size={64} />
        <h1>Scan. Analyze. Nourish.</h1>
        <p>Your everyday Indian nutrition companion.</p>
      </div>
      <form className="card auth" onSubmit={submit}>
        <h2>{register ? 'Create your account' : 'Welcome back'}</h2>
        <p>{register ? 'Start your nutrition journey.' : 'Sign in to NutriVision AI.'}</p>
        {register && (
          <label>
            Full name
            <input autoComplete="name" required value={name} onChange={(e) => N(e.target.value)} />
          </label>
        )}
        <label>
          Email address
          <input type="email" autoComplete="email" required value={email} onChange={(e) => E(e.target.value)} />
        </label>
        <label>
          Password
          <div className="password-field">
            <input
              type={show ? 'text' : 'password'}
              autoComplete={register ? 'new-password' : 'current-password'}
              minLength={register ? 8 : undefined}
              required
              value={password}
              onChange={(e) => P(e.target.value)}
            />
            <button
              type="button"
              className="ghost"
              aria-label={show ? 'Hide password' : 'Show password'}
              onClick={() => S(!show)}
            >
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </label>
        {register && (
          <label>
            Confirm password
            <input
              type={show ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(e) => C(e.target.value)}
            />
          </label>
        )}
        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}
        <button disabled={busy}>
          {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
        </button>
        <p>
          {register ? 'Already have an account?' : 'New to NutriVision?'}{' '}
          <a href={register ? '#login' : '#register'}>{register ? 'Sign in' : 'Register'}</a>
        </p>
        {!api && (
          <p className="muted">
            Preview only. Do not enter real credentials. <a href="#dashboard">Explore demo</a>
          </p>
        )}
      </form>
    </section>
  );
}