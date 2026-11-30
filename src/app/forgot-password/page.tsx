'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Church } from 'lucide-react';
import { apiRequest } from '../../lib/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiRequest('/auth/password-recovery', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setMessage('If an active account matches that email address, a password reset link will be sent.');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Password recovery could not be requested.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-panel">
        <div className="login-brand"><span className="brand-mark"><Church size={20} /></span><span className="brand-copy"><strong>graceflow</strong><small>CHURCH MANAGEMENT</small></span></div>
        <h1>Reset your password</h1>
        <p className="login-intro">Enter your account email. If it is registered, we’ll send a one-time reset link.</p>
        <form className="login-form" onSubmit={submit}>
          <label>Email address<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} /></label>
          {message && <p role="status">{message}</p>}
          {error && <p className="login-error" role="alert">{error}</p>}
          <button className="primary-button login-submit" disabled={busy}>{busy ? 'Requesting…' : 'Send reset link'}</button>
        </form>
        <Link href="/login" className="text-action"><ArrowLeft size={15} /> Back to sign in</Link>
      </section>
    </main>
  );
}
