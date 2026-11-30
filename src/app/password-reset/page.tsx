'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { Church } from 'lucide-react';
import { apiRequest } from '../../lib/api';

function PasswordResetForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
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
      await apiRequest('/auth/password-recovery/complete', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });
      setMessage('Your password has been updated. You can now sign in.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'The reset link could not be used.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-panel">
        <div className="login-brand"><span className="brand-mark"><Church size={20} /></span><span className="brand-copy"><strong>graceflow</strong><small>CHURCH MANAGEMENT</small></span></div>
        <h1>Choose a new password</h1>
        <p className="login-intro">Use at least 12 characters with uppercase, lowercase, and a number.</p>
        {!token && <p className="login-error" role="alert">This reset link is missing its token.</p>}
        {!message && <form className="login-form" onSubmit={submit}>
          <label>New password<input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={12} maxLength={256} pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{12,}" required disabled={!token} /></label>
          <label>Confirm password<input type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} minLength={12} maxLength={256} required disabled={!token} /></label>
          {error && <p className="login-error" role="alert">{error}</p>}
          <button className="primary-button login-submit" disabled={busy || !token}>{busy ? 'Updating…' : 'Update password'}</button>
        </form>}
        {message && <p role="status">{message}</p>}
        <Link href="/login" className="text-action">Return to sign in</Link>
      </section>
    </main>
  );
}

export default function PasswordResetPage() {
  return <Suspense fallback={<main className="login-page"><p>Loading password reset…</p></main>}><PasswordResetForm /></Suspense>;
}
