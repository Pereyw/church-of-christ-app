'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Church, RefreshCw, UserPlus } from 'lucide-react';
import { authenticatedRequest } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-provider';

type UserRole = 'administrator' | 'elder' | 'deacon' | 'ministry_leader' | 'member';
type ManagedUser = {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  invitationPending: boolean;
  requiresInvitation: boolean;
  createdAt: string;
};

const ROLES: { value: UserRole; label: string }[] = [
  { value: 'administrator', label: 'Administrator' },
  { value: 'elder', label: 'Elder' },
  { value: 'deacon', label: 'Deacon' },
  { value: 'ministry_leader', label: 'Ministry leader' },
  { value: 'member', label: 'Member' },
];

export default function AdminUsersPage() {
  const router = useRouter();
  const { status, session } = useAuth();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('member');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadUsers() {
    if (!session?.accessToken) return;
    try {
      setUsers(await authenticatedRequest<ManagedUser[]>('/users', session.accessToken));
      setError('');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load user accounts.');
    }
  }

  useEffect(() => {
    if (status === 'unauthenticated') router.replace('/login');
    if (status === 'authenticated' && session?.user.role !== 'administrator') router.replace('/');
    if (status !== 'authenticated' || session?.user.role !== 'administrator') return;
    void authenticatedRequest<ManagedUser[]>('/users', session.accessToken)
      .then((result) => {
        setUsers(result);
        setError('');
      })
      .catch((requestError: unknown) => {
        setError(requestError instanceof Error ? requestError.message : 'Could not load user accounts.');
      });
  }, [router, session, status]);

  async function inviteUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.accessToken) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await authenticatedRequest('/users/invitations', session.accessToken, {
        method: 'POST',
        body: JSON.stringify({ fullName, email, role }),
      });
      setFullName('');
      setEmail('');
      setNotice('Invitation email sent.');
      await loadUsers();
    } catch (requestError) {
      const message = requestError instanceof Error ? requestError.message : 'Invitation could not be sent.';
      await loadUsers();
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  async function updateUser(user: ManagedUser, update: { role?: UserRole; isActive?: boolean }) {
    if (!session?.accessToken) return;
    setError('');
    setNotice('');
    try {
      await authenticatedRequest(`/users/${user.id}/${update.role ? 'role' : 'active'}`, session.accessToken, {
        method: 'PATCH',
        body: JSON.stringify(update),
      });
      setNotice('Account updated.');
      await loadUsers();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Account update failed.');
    }
  }

  async function resendInvitation(user: ManagedUser) {
    if (!session?.accessToken) return;
    setError('');
    setNotice('');
    try {
      await authenticatedRequest(`/users/${user.id}/invitation`, session.accessToken, { method: 'POST' });
      setNotice(`Invitation resent to ${user.email}.`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Invitation could not be resent.');
    }
  }

  if (status !== 'authenticated' || session?.user.role !== 'administrator') {
    return <main className="login-page"><p>Loading administrator tools…</p></main>;
  }

  return (
    <main className="login-page">
      <section className="login-panel" style={{ width: 'min(900px, 100%)' }}>
        <div className="login-brand"><span className="brand-mark"><Church size={20} /></span><span className="brand-copy"><strong>graceflow</strong><small>ADMINISTRATOR TOOLS</small></span></div>
        <Link href="/" className="text-action"><ArrowLeft size={15} /> Return to workspace</Link>
        <h1>Accounts and roles</h1>
        <p className="login-intro">Invite users by email, assign a role, and deactivate accounts when access should end. New accounts remain inactive until the invitation is accepted.</p>

        <form className="login-form" onSubmit={inviteUser}>
          <label>Full name<input value={fullName} onChange={(event) => setFullName(event.target.value)} minLength={2} maxLength={200} required /></label>
          <label>Email address<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} required /></label>
          <label>Role<select value={role} onChange={(event) => setRole(event.target.value as UserRole)}>{ROLES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
          {error && <p className="login-error" role="alert">{error}</p>}
          {notice && <p role="status">{notice}</p>}
          <button className="primary-button login-submit" disabled={busy}>{busy ? 'Sending invitation…' : <><UserPlus size={16} /> Invite user</>}</button>
        </form>

        <div className="panel-heading" style={{ marginTop: 32 }}>
          <div><div className="section-kicker">ACCESS CONTROL</div><h2>Church accounts</h2></div>
          <button className="secondary-button" onClick={() => void loadUsers()}><RefreshCw size={15} /> Refresh</button>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{users.map((user) => <tr key={user.id}>
              <td>{user.fullName}</td>
              <td>{user.email}</td>
              <td><select aria-label={`Role for ${user.fullName}`} value={user.role} disabled={user.id === session.user.id} onChange={(event) => void updateUser(user, { role: event.target.value as UserRole })}>
                {ROLES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select></td>
              <td>{user.isActive ? 'Active' : user.requiresInvitation ? user.invitationPending ? 'Invitation pending' : 'Invitation expired' : 'Inactive'}</td>
              <td>
                {!user.isActive && user.requiresInvitation
                  ? <button className="text-action" onClick={() => void resendInvitation(user)}>Resend invite</button>
                  : <button className="text-action" disabled={user.id === session.user.id} onClick={() => void updateUser(user, { isActive: !user.isActive })}>{user.isActive ? 'Deactivate' : 'Activate'}</button>}
              </td>
            </tr>)}</tbody>
          </table>
          {users.length === 0 && <p className="login-intro">No accounts are available.</p>}
        </div>
      </section>
    </main>
  );
}
