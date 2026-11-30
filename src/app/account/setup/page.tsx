'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Church } from 'lucide-react';
import { apiRequest } from '../../../lib/api';

function AccountSetupForm() {
  const token = useSearchParams().get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (password !== confirmation) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/auth/invitations/accept', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      setMessage('Your account is ready. Sign in with your email and new password.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'The invitation could not be accepted.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-panel">
        <div className="login-brand"><span className="brand-mark"><Church size={20} /></span><span className="brand-copy"><strong>graceflow</strong><small>CHURCH MANAGEMENT</small></span></div>
        <h1>Set up your account</h1>
        <p className="login-intro">Create a password with at least 12 characters, including uppercase, lowercase, and a number.</p>
        {!token && <p className="login-error" role="alert">This invitation is missing its token.</p>}
        {!message && <form className="login-form" onSubmit={submit}>
          <label>Password<input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={12} maxLength={256} pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{12,}" required disabled={!token} /></label>
          <label>Confirm password<input type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} minLength={12} maxLength={256} required disabled={!token} /></label>
          {error && <p className="login-error" role="alert">{error}</p>}
          <button className="primary-button login-submit" disabled={busy || !token}>{busy ? 'Setting up…' : 'Create account'}</button>
        </form>}
        {message && <p role="status">{message}</p>}
        <Link href="/login" className="text-action">Go to sign in</Link>
      </section>
    </main>
  );
}

export default function AccountSetupPage() {
  return <Suspense fallback={<main className="login-page"><p>Loading account setup…</p></main>}><AccountSetupForm /></Suspense>;
}
