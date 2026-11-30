'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Church, LockKeyhole } from 'lucide-react';
import { useAuth } from '../../lib/auth-provider';

const DEMO_MODE = process.env.NEXT_PUBLIC_GRACEFLOW_DEMO_MODE === 'true'
  && process.env.NODE_ENV !== 'production';

export default function LoginPage() {
  const router = useRouter();
  const { status, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (status === 'authenticated') router.replace('/');
  }, [router, status]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      router.replace('/');
    } catch {
      setError('We could not sign you in. Check your email and password, then try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-panel" aria-labelledby="login-title">
        <div className="login-brand"><span className="brand-mark"><Church size={20} /></span><span className="brand-copy"><strong>graceflow</strong><small>CHURCH MANAGEMENT</small></span></div>
        <div className="login-kicker"><span className="live-dot" />CHURCH OF CHRIST · LASHIBI</div>
        <h1 id="login-title">Welcome back</h1>
        <p className="login-intro">Sign in to your congregation workspace.</p>
        <form className="login-form" onSubmit={submit}>
          <label>Email address<input type="email" name="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required={!DEMO_MODE} maxLength={254} /></label>
          <label>Password<input type="password" name="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required={!DEMO_MODE} minLength={DEMO_MODE ? undefined : 12} maxLength={256} /></label>
          {error && <p className="login-error" role="alert">{error}</p>}
          <button className="primary-button login-submit" type="submit" disabled={submitting || status === 'loading'}>{submitting ? 'Signing in…' : DEMO_MODE ? 'Enter demo workspace' : 'Sign in'}<ArrowRight size={16} /></button>
        </form>
        {!DEMO_MODE && <Link href="/forgot-password" className="text-action">Forgot your password?</Link>}
        <div className="login-security-note"><LockKeyhole size={15} /><span>Access is limited to invited church administrators and leaders.</span></div>
      </section>
      <aside className="login-aside"><span className="login-aside-mark"><Church size={22} /></span><span className="login-aside-rule" /><p>Care for one another.<br />Serve together.</p><small>CHURCH OF CHRIST · LASHIBI</small></aside>
    </main>
  );
}
