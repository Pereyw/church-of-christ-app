'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, Church, LogOut, UserRoundPlus } from 'lucide-react';
import { authenticatedRequest } from '../../lib/api';
import { useAuth } from '../../lib/auth-provider';

type ServiceId = 'sunday' | 'wednesday' | 'friday';
type Guardian = { id: string; name: string };
type RosterMember = { id: string; name: string; householdId: string | null; household: string | null; guardians: Guardian[] };
type CheckInRecord = {
  id: string;
  memberId: string | null;
  memberName: string | null;
  visitorName: string | null;
  checkedInAt: string;
  checkedOutAt: string | null;
  pickedUpByMemberId: string | null;
  pickedUpByName: string | null;
};
type CheckInData = { service: { id: string } | null; roster: RosterMember[]; checkIns: CheckInRecord[] };

const API_SERVICES: { id: ServiceId; label: string; weekday: number }[] = [
  { id: 'sunday', label: 'Sunday service', weekday: 0 },
  { id: 'wednesday', label: 'Wednesday service', weekday: 3 },
  { id: 'friday', label: 'Friday service', weekday: 5 },
];

function localDateForWeekday(weekday: number) {
  const date = new Date();
  date.setDate(date.getDate() + ((weekday - date.getDay() + 7) % 7));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function CheckInPage() {
  const router = useRouter();
  const { status, session } = useAuth();
  const [serviceId, setServiceId] = useState<ServiceId>('sunday');
  const [date, setDate] = useState(localDateForWeekday(0));
  const [data, setData] = useState<CheckInData>({ service: null, roster: [], checkIns: [] });
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [visitorName, setVisitorName] = useState('');
  const [guardianForMember, setGuardianForMember] = useState<Record<string, string>>({});
  const [childMemberId, setChildMemberId] = useState('');
  const [guardianMemberId, setGuardianMemberId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const isAdministrator = session?.user.role === 'administrator';

  async function loadCheckIns() {
    if (!session?.accessToken) return;
    try {
      const query = new URLSearchParams({ serviceId, date });
      setData(await authenticatedRequest<CheckInData>(`/attendance/check-ins?${query}`, session.accessToken));
      setError('');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load check-in records.');
    }
  }

  useEffect(() => {
    if (status === 'unauthenticated') router.replace('/login');
    if (status === 'authenticated' && session?.user.role === 'member') router.replace('/');
    if (status !== 'authenticated' || !session || session.user.role === 'member') return;
    const query = new URLSearchParams({ serviceId, date });
    void authenticatedRequest<CheckInData>(`/attendance/check-ins?${query}`, session.accessToken)
      .then((result) => {
        setData(result);
        setError('');
      })
      .catch((requestError: unknown) => {
        setError(requestError instanceof Error ? requestError.message : 'Could not load check-in records.');
      });
  }, [date, router, serviceId, session, status]);

  const checkedInMemberIds = useMemo(() => new Set(data.checkIns.filter((record) => record.memberId).map((record) => record.memberId)), [data.checkIns]);
  const availableMembers = data.roster.filter((member) => !checkedInMemberIds.has(member.id));
  const guardianOptions = childMemberId
    ? data.roster.filter((member) => {
      const child = data.roster.find((candidate) => candidate.id === childMemberId);
      return member.id !== childMemberId
        && member.householdId
        && member.householdId === child?.householdId
        && !child?.guardians.some((guardian) => guardian.id === member.id);
    })
    : [];

  async function submitCheckIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.accessToken) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await authenticatedRequest('/attendance/check-ins', session.accessToken, {
        method: 'POST',
        body: JSON.stringify({
          serviceId,
          date,
          ...(selectedMemberId ? { memberId: selectedMemberId } : { visitorName }),
        }),
      });
      setSelectedMemberId('');
      setVisitorName('');
      setNotice('Check-in recorded.');
      await loadCheckIns();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Check-in failed.');
    } finally {
      setBusy(false);
    }
  }

  async function checkOut(record: CheckInRecord) {
    if (!session?.accessToken) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await authenticatedRequest(`/attendance/check-ins/${record.id}/check-out`, session.accessToken, {
        method: 'PATCH',
        body: JSON.stringify({
          ...(record.memberId && guardianForMember[record.memberId]
            ? { guardianMemberId: guardianForMember[record.memberId] }
            : {}),
        }),
      });
      setNotice('Check-out recorded.');
      await loadCheckIns();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Check-out failed.');
    } finally {
      setBusy(false);
    }
  }

  async function addGuardian(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.accessToken || !childMemberId || !guardianMemberId) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await authenticatedRequest(`/attendance/members/${childMemberId}/guardians`, session.accessToken, {
        method: 'POST',
        body: JSON.stringify({ guardianMemberId }),
      });
      setNotice('Authorized guardian added.');
      setGuardianMemberId('');
      await loadCheckIns();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Guardian could not be added.');
    } finally {
      setBusy(false);
    }
  }

  if (status !== 'authenticated' || !session || session.user.role === 'member') {
    return <main className="login-page"><p>Loading attendance check-in…</p></main>;
  }

  return (
    <main className="login-page">
      <section className="login-panel" style={{ width: 'min(1000px, 100%)' }}>
        <div className="login-brand"><span className="brand-mark"><Church size={20} /></span><span className="brand-copy"><strong>graceflow</strong><small>ATTENDANCE CHECK-IN</small></span></div>
        <Link href="/" className="text-action"><ArrowLeft size={15} /> Return to workspace</Link>
        <h1>Service check-in</h1>
        <p className="login-intro">Record individual arrivals and departures. Members with authorized guardians require a guardian selection at check-out.</p>

        <div className="login-form">
          <label>Service<select value={serviceId} onChange={(event) => {
            const next = API_SERVICES.find((service) => service.id === event.target.value);
            if (next) {
              setServiceId(next.id);
              setDate(localDateForWeekday(next.weekday));
            }
          }}>{API_SERVICES.map((service) => <option key={service.id} value={service.id}>{service.label}</option>)}</select></label>
          <label>Service date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
          <button type="button" className="secondary-button" onClick={() => void loadCheckIns()}>Load roster</button>
        </div>

        <form className="login-form" onSubmit={submitCheckIn}>
          <div className="panel-heading"><div><div className="section-kicker">ARRIVAL</div><h2>Check someone in</h2></div></div>
          <label>Member<select value={selectedMemberId} onChange={(event) => { setSelectedMemberId(event.target.value); setVisitorName(''); }}><option value="">Visitor instead</option>{availableMembers.map((member) => <option key={member.id} value={member.id}>{member.name}{member.household ? ` · ${member.household}` : ''}</option>)}</select></label>
          {!selectedMemberId && <label>Visitor name<input value={visitorName} onChange={(event) => setVisitorName(event.target.value)} minLength={2} maxLength={200} required /></label>}
          <button className="primary-button login-submit" disabled={busy || (!selectedMemberId && !visitorName.trim())}>{busy ? 'Recording…' : <><Check size={16} /> Check in</>}</button>
        </form>

        <div className="panel-heading" style={{ marginTop: 32 }}>
          <div><div className="section-kicker">CURRENT SERVICE</div><h2>People checked in</h2></div>
          <span className="results-count">{data.checkIns.length}</span>
        </div>
        <div className="broadcast-history">
          {data.checkIns.map((record) => {
            const member = data.roster.find((candidate) => candidate.id === record.memberId);
            const activeGuardians = member?.guardians ?? [];
            return <div className="broadcast-row" key={record.id}>
              <span className="broadcast-icon">{record.checkedOutAt ? <Check size={17} /> : <LogOut size={17} />}</span>
              <div className="broadcast-copy"><strong>{record.memberName ?? record.visitorName}</strong><span>{record.checkedOutAt ? `Checked out${record.pickedUpByName ? ` · picked up by ${record.pickedUpByName}` : ''}` : `Checked in at ${new Date(record.checkedInAt).toLocaleTimeString()}`}</span></div>
              {!record.checkedOutAt && <>
                {activeGuardians.length > 0 && <select aria-label={`Authorized guardian for ${record.memberName}`} value={guardianForMember[record.memberId ?? ''] ?? ''} onChange={(event) => setGuardianForMember((current) => ({ ...current, [record.memberId!]: event.target.value }))}>
                  <option value="">Choose guardian</option>{activeGuardians.map((guardian) => <option key={guardian.id} value={guardian.id}>{guardian.name}</option>)}
                </select>}
                <button className="text-action" disabled={busy || (activeGuardians.length > 0 && !guardianForMember[record.memberId ?? ''])} onClick={() => void checkOut(record)}>Check out</button>
              </>}
            </div>;
          })}
          {data.checkIns.length === 0 && <p className="login-intro">No one has checked in for this service yet.</p>}
        </div>

        {isAdministrator && <form className="login-form" onSubmit={addGuardian} style={{ marginTop: 32 }}>
          <div className="panel-heading"><div><div className="section-kicker">FAMILY SAFETY</div><h2>Authorized pickup</h2></div><UserRoundPlus size={18} /></div>
          <p className="login-intro">Link a member to an authorized pickup contact in the same household. Only linked guardians can be selected at check-out.</p>
          <label>Member requiring pickup<select value={childMemberId} onChange={(event) => { setChildMemberId(event.target.value); setGuardianMemberId(''); }} required><option value="">Choose member</option>{data.roster.filter((member) => !!member.householdId).map((member) => <option key={member.id} value={member.id}>{member.name} · {member.household}</option>)}</select></label>
          <label>Authorized guardian<select value={guardianMemberId} onChange={(event) => setGuardianMemberId(event.target.value)} required disabled={!childMemberId}><option value="">Choose household member</option>{guardianOptions.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label>
          {childMemberId && data.roster.find((member) => member.id === childMemberId)?.guardians.map((guardian) => <span key={guardian.id}>{guardian.name} <button type="button" className="text-action" onClick={async () => {
            if (!session?.accessToken) return;
            setBusy(true);
            try {
              await authenticatedRequest(`/attendance/members/${childMemberId}/guardians/${guardian.id}`, session.accessToken, { method: 'DELETE' });
              setNotice('Authorized guardian removed.');
              await loadCheckIns();
            } catch (requestError) {
              setError(requestError instanceof Error ? requestError.message : 'Guardian could not be removed.');
            } finally {
              setBusy(false);
            }
          }}>Remove</button></span>)}
          <button className="secondary-button" disabled={busy || !guardianMemberId}><UserRoundPlus size={15} /> Add authorized guardian</button>
        </form>}
        {error && <p className="login-error" role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </section>
    </main>
  );
}
