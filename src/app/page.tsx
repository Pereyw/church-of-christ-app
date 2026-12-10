'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Papa from 'papaparse';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Baby,
  Bell,
  CalendarCheck2,
  CalendarDays,
  Check,
  ChevronDown,
  Church,
  CircleAlert,
  Clock3,
  CalendarClock,
  Download,
  FileSpreadsheet,
  HandCoins,
  HandHeart,
  HeartHandshake,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  MessageCircle,
  Plus,
  Printer,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  UsersRound,
  Upload,
  WalletCards,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../lib/auth-provider';
import type { DemoState } from '../lib/demo-state';

type Section = 'Overview' | 'People' | 'Attendance' | 'Mid-week' | 'Giving' | 'Reports' | 'Messages';
type CommunicationChannel = 'whatsapp' | 'sms' | 'email';
type Member = { id?: string; name: string; role: string; group: string; status: string; initials: string; color: string; household?: string; householdId?: string | null; phone?: string; email?: string; consentedChannels: CommunicationChannel[] };
type Household = { id: string; name: string; memberCount: number; createdAt?: string };
type ServiceId = 'wednesday' | 'friday' | 'sunday';
type AttendanceBreakdown = { men: number; women: number; children: number; visitors: number };
type AttendanceRecord = { id?: string; serviceId: ServiceId; date: string; count: number; inPerson?: AttendanceBreakdown | null; zoom?: AttendanceBreakdown | null };
type AttendanceChartService = ServiceId | 'all';
type ReportPeriod = 'monthly' | 'quarterly' | 'yearly';
type GivingAdjustment = { id?: string; fund: string; amount: number; date: string; method?: string; paymentMethod?: string | null; reference?: string | null };
type FinancialReportDetail = { id?: string; periodKey: string; openingBalance: number; closingCash: number; closingBank: number; reviewedBy?: { id: string; fullName: string } | null; notes: string };
type BroadcastRecord = { id: string; title: string; audience: string; channels: CommunicationChannel[]; recipients: number; recipientsByChannel: Partial<Record<CommunicationChannel, number>>; deliveryCounts?: Partial<Record<string, number>>; status: 'Queued' | 'Scheduled' | 'Sending' | 'Cancelled' | 'Completed' | 'Failed' | 'Draft'; scheduledFor?: string; createdAt: string };

const navigation: { label: Section; icon: LucideIcon }[] = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'People', icon: UsersRound },
  { label: 'Attendance', icon: CalendarCheck2 },
  { label: 'Mid-week', icon: CalendarDays },
  { label: 'Giving', icon: HandCoins },
  { label: 'Reports', icon: FileSpreadsheet },
  { label: 'Messages', icon: MessageSquareText },
];

const memberCsvTemplate = 'full_name,ministry_group,role,status,household,phone,email,whatsapp_consent,sms_consent,email_consent\n';
const API_BASE = process.env.NEXT_PUBLIC_GRACEFLOW_API_URL ?? 'http://localhost:4000/api';
const DEMO_MODE = process.env.NEXT_PUBLIC_GRACEFLOW_DEMO_MODE === 'true'
  && process.env.NODE_ENV !== 'production';

function reportDateRanges(period: ReportPeriod, now: Date) {
  const year = now.getFullYear();
  const month = now.getMonth();
  if (period === 'monthly') {
    const start = new Date(year, month, 1);
    const end = new Date(year, month + 1, 0);
    const previousStart = new Date(year, month - 1, 1);
    const previousEnd = new Date(year, month, 0);
    return {
      start: start.toISOString().slice(0, 10),
      end: end.toISOString().slice(0, 10),
      previousStart: previousStart.toISOString().slice(0, 10),
      previousEnd: previousEnd.toISOString().slice(0, 10),
      label: now.toLocaleDateString('en-GH', { month: 'long', year: 'numeric' }),
      previousLabel: previousStart.toLocaleDateString('en-GH', { month: 'long', year: 'numeric' }),
      key: `${year}-${String(month + 1).padStart(2, '0')}`,
    };
  }
  if (period === 'quarterly') {
    const quarterStartMonth = Math.floor(month / 3) * 3;
    const previousQuarterStart = new Date(year, quarterStartMonth - 3, 1);
    const currentQuarter = Math.floor(month / 3) + 1;
    const previousQuarter = currentQuarter === 1 ? 4 : currentQuarter - 1;
    const previousYear = currentQuarter === 1 ? year - 1 : year;
    return {
      start: new Date(year, quarterStartMonth, 1).toISOString().slice(0, 10),
      end: new Date(year, quarterStartMonth + 3, 0).toISOString().slice(0, 10),
      previousStart: previousQuarterStart.toISOString().slice(0, 10),
      previousEnd: new Date(year, quarterStartMonth, 0).toISOString().slice(0, 10),
      label: `Q${currentQuarter} ${year}`,
      previousLabel: `Q${previousQuarter} ${previousYear}`,
      key: `${year}-Q${currentQuarter}`,
    };
  }
  return {
    start: `${year}-01-01`,
    end: `${year}-12-31`,
    previousStart: `${year - 1}-01-01`,
    previousEnd: `${year - 1}-12-31`,
    label: `${year}`,
    previousLabel: `${year - 1}`,
    key: `${year}-YEAR`,
  };
}

const serviceSchedules: { id: ServiceId; name: string; weekday: string; time: string }[] = [
  { id: 'wednesday', name: 'Wednesday Bible Study', weekday: 'Wednesday', time: '6:30 pm' },
  { id: 'friday', name: 'Friday Prayer Meeting', weekday: 'Friday', time: '6:30 pm' },
  { id: 'sunday', name: 'Sunday Worship', weekday: 'Sunday', time: '9:00 am' },
];

function emptyAttendanceBreakdown(): AttendanceBreakdown {
  return { men: 0, women: 0, children: 0, visitors: 0 };
}

function countedPeople(breakdown: AttendanceBreakdown | null | undefined) {
  return breakdown ? breakdown.men + breakdown.women + breakdown.children : 0;
}

function AttendanceBreakdownFields({ title, value, onChange }: {
  title: string;
  value: AttendanceBreakdown;
  onChange: (field: keyof AttendanceBreakdown, value: number) => void;
}) {
  return <fieldset className="attendance-breakdown-group">
    <legend>{title}</legend>
    <div className="attendance-breakdown-grid">
      {(['men', 'women', 'children', 'visitors'] as const).map((field) => <label key={field}>{field === 'men' ? 'Men' : field === 'women' ? 'Women' : field === 'children' ? 'Children' : 'Visitors'}
        <input type="number" min="0" max="10000" step="1" value={value[field]} onChange={(event) => onChange(field, Number(event.target.value) || 0)} required />
      </label>)}
    </div>
    <small>Visitors are included in these counts, not added to them.</small>
  </fieldset>;
}

function nextServiceDate(serviceId: ServiceId, from = new Date()) {
  const weekdays: Record<ServiceId, number> = { sunday: 0, wednesday: 3, friday: 5 };
  const date = new Date(from);
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + ((weekdays[serviceId] - date.getDay() + 7) % 7));
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function MetricCard({ label, value, note, change, icon: Icon, tone, direction = 'up' }: {
  label: string; value: string; note: string; change: string; icon: LucideIcon; tone: string; direction?: 'up' | 'down';
}) {
  const Trend = direction === 'up' ? ArrowUpRight : ArrowDownRight;
  return (
    <article className="metric-card">
      <div className="metric-topline"><span>{label}</span><span className={`metric-icon ${tone}`}><Icon size={18} strokeWidth={1.8} /></span></div>
      <div className="metric-value">{value}</div>
      <div className="metric-note"><span className={`trend ${direction}`}><Trend size={13} />{change}</span>{note}</div>
    </article>
  );
}

function MemberTable({ members, onEdit, emptyMessage = 'No members match this search.' }: {
  members: Member[];
  onEdit?: (member: Member) => void;
  emptyMessage?: string;
}) {
  return (
    <div className="table-wrap">
      <table className="member-table">
        <thead><tr><th>Member</th><th>Ministry group</th><th>Connection</th><th>Message consent</th><th aria-label="Actions" /></tr></thead>
        <tbody>{members.map((member) => <tr key={member.id ?? member.name}>
          <td><div className="member-cell"><span className={`avatar ${member.color}`}>{member.initials}</span><span><strong>{member.name}</strong><small>{member.household ? `${member.role} · ${member.household}` : member.role}</small></span></div></td>
          <td>{member.group}</td>
          <td><span className={`status-pill ${member.status === 'Active' ? 'active' : member.status === 'New here' ? 'new' : 'followup'}`}><span />{member.status}</span></td>
          <td><div className="member-consents">{member.consentedChannels.length > 0 ? member.consentedChannels.map((channel) => <span key={channel}>{channel === 'whatsapp' ? 'WhatsApp' : channel === 'sms' ? 'SMS' : 'Email'}</span>) : <span className="consent-none">No opt-in</span>}</div></td>
          <td>{onEdit && <button className="icon-button row-action" aria-label={`Edit ${member.name}`} onClick={() => onEdit(member)}><ChevronDown size={16} /></button>}</td>
        </tr>)}</tbody>
      </table>
      {members.length === 0 && <div className="empty-state"><Search size={20} /><span>{emptyMessage}</span></div>}
    </div>
  );
}

function memberStatusLabel(status: string) {
  return ({ active: 'Active', new_here: 'New here', inactive: 'Inactive', needs_visit: 'Needs a visit' } as Record<string, string>)[status] ?? status;
}

function memberStatusCode(status: string) {
  const normalized = status.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (['new_here', 'visitor', 'new'].includes(normalized)) return 'new_here';
  if (['inactive', 'needs_visit'].includes(normalized)) return normalized;
  return 'active';
}

function isSupportedMemberStatus(status: string) {
  return ['', 'active', 'active_member', 'member', 'new_here', 'visitor', 'new', 'inactive', 'needs_visit'].includes(
    status.trim().toLowerCase().replace(/[\s-]+/g, '_'),
  );
}

function memberFromApi(record: {
  id: string;
  fullName: string;
  ministryGroup: string;
  role: string;
  status: string;
  household: { id: string; name: string } | null;
  phone: string | null;
  email: string | null;
  consentedChannels: CommunicationChannel[];
}, index: number): Member {
  return {
    id: record.id,
    name: record.fullName,
    role: record.role,
    group: record.ministryGroup,
    status: memberStatusLabel(record.status),
    initials: record.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase(),
    color: ['blue', 'gold', 'green', 'rose', 'lilac'][index % 5],
    household: record.household?.name,
    householdId: record.household?.id ?? null,
    phone: record.phone ?? undefined,
    email: record.email ?? undefined,
    consentedChannels: record.consentedChannels,
  };
}

function broadcastFromApi(record: {
  id: string;
  title: string;
  audienceType: string;
  audienceValue: string | null;
  channels: CommunicationChannel[];
  recipientCount: number;
  recipientsByChannel: Partial<Record<CommunicationChannel, number>>;
  deliveryCounts?: Partial<Record<string, number>>;
  status: string;
  scheduledAt: string | null;
  createdAt: string;
}): BroadcastRecord {
  const statuses: Record<string, BroadcastRecord['status']> = {
    draft: 'Draft',
    scheduled: 'Scheduled',
    queued: 'Queued',
    sending: 'Sending',
    completed: 'Completed',
    cancelled: 'Cancelled',
    failed: 'Failed',
  };
  return {
    id: record.id,
    title: record.title,
    audience: record.audienceType === 'all' ? 'All opted-in members' : record.audienceValue ?? 'Selected audience',
    channels: record.channels,
    recipients: record.recipientCount,
    recipientsByChannel: record.recipientsByChannel,
    deliveryCounts: record.deliveryCounts,
    status: statuses[record.status] ?? 'Failed',
    scheduledFor: record.scheduledAt ? new Date(record.scheduledAt).toLocaleString('en-GH', { dateStyle: 'medium', timeStyle: 'short' }) : undefined,
    createdAt: new Date(record.createdAt).toLocaleString('en-GH', { dateStyle: 'medium', timeStyle: 'short' }),
  };
}

export default function Home() {
  const router = useRouter();
  const { status: authStatus, session, logout } = useAuth();
  const [currentDate, setCurrentDate] = useState<Date | null>(null);
  const todayLabel = currentDate?.toLocaleDateString('en-GH', { weekday: 'long', day: 'numeric', month: 'long' }) ?? '';
  const greeting = !currentDate ? 'Welcome' : currentDate.getHours() < 12 ? 'Good morning' : currentDate.getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const displayName = session?.user.name.split(/\s+/)[0] ?? 'there';
  const [section, setSection] = useState<Section>('Overview');
  const [members, setMembers] = useState<Member[]>([]);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState<'member' | 'giving' | 'message' | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<Member[]>([]);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importFileName, setImportFileName] = useState('');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [attendees, setAttendees] = useState(0);
  const [selectedService, setSelectedService] = useState<ServiceId>('wednesday');
  const [attendanceChartService, setAttendanceChartService] = useState<AttendanceChartService>('sunday');
  const [serviceDate, setServiceDate] = useState('');
  const [inPersonAttendance, setInPersonAttendance] = useState<AttendanceBreakdown>(emptyAttendanceBreakdown);
  const [zoomAttendance, setZoomAttendance] = useState<AttendanceBreakdown>(emptyAttendanceBreakdown);
  const [attendanceBreakdownEdited, setAttendanceBreakdownEdited] = useState(false);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [givingTotal, setGivingTotal] = useState(0);
  const [givingAdjustments, setGivingAdjustments] = useState<GivingAdjustment[]>([]);
  const [reportDetails, setReportDetails] = useState<FinancialReportDetail[]>([]);
  const [reportOpeningBalance, setReportOpeningBalance] = useState('');
  const [reportClosingCash, setReportClosingCash] = useState('');
  const [reportClosingBank, setReportClosingBank] = useState('');
  const [reportNotes, setReportNotes] = useState('');
  const [operationalDataError, setOperationalDataError] = useState('');
  const [reportPeriod, setReportPeriod] = useState<ReportPeriod>('monthly');
  const [messageKind, setMessageKind] = useState<'program' | 'announcement'>('program');
  const [messageTitle, setMessageTitle] = useState('This week at Church of Christ, Lashibi');
  const [messageBody, setMessageBody] = useState('Wednesday · Bible Study · 6:30 pm\nFriday · Prayer Meeting · 6:30 pm\nSunday · Worship and Lord\'s Day offering · 9:00 am\n\nWe look forward to worshipping and serving together.');
  const [messageAudience, setMessageAudience] = useState('all');
  const [selectedChannels, setSelectedChannels] = useState<CommunicationChannel[]>(['whatsapp', 'sms']);
  const [scheduledAt, setScheduledAt] = useState('');
  const [broadcastHistory, setBroadcastHistory] = useState<BroadcastRecord[]>([]);
  const broadcastSequence = useRef(0);

  useEffect(() => {
    const updateTime = () => {
      const current = new Date();
      setCurrentDate(current);
      setServiceDate((date) => date || nextServiceDate('wednesday', current));
    };
    const timer = window.setTimeout(updateTime, 0);
    const interval = window.setInterval(updateTime, 60_000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (authStatus !== 'authenticated' || !session) return;
    const controller = new AbortController();
    const loadOperationalData = async () => {
      try {
        if (DEMO_MODE && session.user.id === 'demo-admin') {
          const response = await fetch('/api/demo/data', { credentials: 'include', signal: controller.signal });
          if (!response.ok) throw new Error('Could not load demo trial records.');
          const state = await response.json() as DemoState;
          setMembers(state.members);
          setBroadcastHistory(state.broadcastHistory);
          setAttendanceRecords(state.attendanceRecords);
          setAttendees([...state.attendanceRecords].filter((record) => record.serviceId === 'sunday').sort((left, right) => left.date.localeCompare(right.date)).at(-1)?.count ?? 0);
          setGivingAdjustments(state.givingAdjustments.map((record) => ({
            fund: record.fund,
            amount: record.amount,
            date: record.date,
            method: record.method,
            reference: record.reference,
          })));
          setGivingTotal(state.givingTotal);
          setReportDetails(state.financialReportDetails.map((detail) => ({
            periodKey: detail.periodKey,
            openingBalance: detail.openingBalance,
            closingCash: detail.closingCash,
            closingBank: detail.closingBank,
            notes: detail.notes,
          })));
          return;
        }

        const headers = { Authorization: `Bearer ${session.accessToken}` };
        const [attendanceResponse, givingResponse, detailsResponse] = await Promise.all([
          fetch(`${API_BASE}/attendance`, { headers, signal: controller.signal }),
          fetch(`${API_BASE}/finance/giving`, { headers, signal: controller.signal }),
          fetch(`${API_BASE}/finance/report-details`, { headers, signal: controller.signal }),
        ]);
        if (!attendanceResponse.ok || !givingResponse.ok || !detailsResponse.ok) {
          throw new Error('Could not load attendance and finance records from the server.');
        }
        const [attendance, giving, details] = await Promise.all([
          attendanceResponse.json() as Promise<AttendanceRecord[]>,
          givingResponse.json() as Promise<GivingAdjustment[]>,
          detailsResponse.json() as Promise<FinancialReportDetail[]>,
        ]);
        setAttendanceRecords(attendance);
        setAttendees([...attendance].filter((record) => record.serviceId === 'sunday').sort((left, right) => left.date.localeCompare(right.date)).at(-1)?.count ?? 0);
        setGivingAdjustments(giving.map((record) => ({
          ...record,
          method: record.paymentMethod ?? undefined,
        })));
        const monthRange = reportDateRanges('monthly', new Date());
        setGivingTotal(giving
          .filter((record) => record.date >= monthRange.start && record.date <= monthRange.end)
          .reduce((total, record) => total + record.amount, 0));
        setReportDetails(details);
        if (['administrator', 'elder'].includes(session.user.role)) {
          const memberRecords: Member[] = [];
          let offset = 0;
          let total = 0;
          do {
            const response = await fetch(`${API_BASE}/members?limit=100&offset=${offset}`, { headers, signal: controller.signal });
            if (!response.ok) throw new Error('Could not load member records from the server.');
            const page = await response.json() as { items: Parameters<typeof memberFromApi>[0][]; total: number };
            total = page.total;
            memberRecords.push(...page.items.map(memberFromApi));
            offset += page.items.length;
          } while (offset < total);
          setMembers(memberRecords);

          const householdsResponse = await fetch(`${API_BASE}/households`, { headers, signal: controller.signal });
          if (!householdsResponse.ok) throw new Error('Could not load household records from the server.');
          setHouseholds(await householdsResponse.json() as Household[]);

          const broadcastsResponse = await fetch(`${API_BASE}/communications/broadcasts`, { headers, signal: controller.signal });
          if (!broadcastsResponse.ok) throw new Error('Could not load broadcast records from the server.');
          const broadcasts = await broadcastsResponse.json() as Parameters<typeof broadcastFromApi>[0][];
          setBroadcastHistory(broadcasts.map(broadcastFromApi));
        }
        setOperationalDataError('');
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setOperationalDataError(error instanceof Error ? error.message : 'Operational records could not be loaded.');
      }
    };
    void loadOperationalData();
    return () => controller.abort();
  }, [authStatus, session]);

  function applyDemoState(state: DemoState) {
    setMembers(state.members);
    setBroadcastHistory(state.broadcastHistory);
    setAttendanceRecords(state.attendanceRecords);
    setAttendees([...state.attendanceRecords].filter((record) => record.serviceId === 'sunday').sort((left, right) => left.date.localeCompare(right.date)).at(-1)?.count ?? 0);
    setGivingAdjustments(state.givingAdjustments.map((record) => ({
      fund: record.fund,
      amount: record.amount,
      date: record.date,
      method: record.method,
      reference: record.reference,
    })));
    setGivingTotal(state.givingTotal);
    setReportDetails(state.financialReportDetails.map((detail) => ({
      periodKey: detail.periodKey,
      openingBalance: detail.openingBalance,
      closingCash: detail.closingCash,
      closingBank: detail.closingBank,
      notes: detail.notes,
    })));
  }

  async function saveOperationalRecord(path: string, payload: Record<string, unknown>, demoAction?: Record<string, unknown>) {
    if (!session) throw new Error('Your session has expired. Sign in again to continue.');
    if (DEMO_MODE && session.user.id === 'demo-admin') {
      const response = await fetch('/api/demo/data', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(demoAction),
      });
      if (!response.ok) throw new Error('The demo server rejected this record.');
      applyDemoState(await response.json() as DemoState);
      return;
    }

    const response = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const result = await response.json().catch(() => null) as { message?: string } | null;
      throw new Error(result?.message ?? 'The server could not save this record.');
    }
    return response.json() as Promise<unknown>;
  }

  async function requestApi<T>(path: string, init: RequestInit = {}): Promise<T> {
    if (!session) throw new Error('Your session has expired. Sign in again to continue.');
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${session.accessToken}`);
    if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
    const result = await response.json().catch(() => null) as { message?: string } | T | null;
    if (!response.ok) {
      const message = result && typeof result === 'object' && 'message' in result && typeof result.message === 'string'
        ? result.message
        : 'The server could not complete this request.';
      throw new Error(message);
    }
    return result as T;
  }

  async function createHousehold() {
    if (isDemoSession) {
      showNotice('Household management requires the production API');
      return;
    }
    const name = window.prompt('Household name')?.trim();
    if (!name) return;
    try {
      const household = await requestApi<Household>('/households', { method: 'POST', body: JSON.stringify({ name }) });
      setHouseholds((current) => [...current, household].sort((left, right) => left.name.localeCompare(right.name)));
      showNotice(`${household.name} household added`);
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Household could not be added');
    }
  }

  async function renameHousehold(household: Household) {
    if (isDemoSession) {
      showNotice('Household management requires the production API');
      return;
    }
    const name = window.prompt('Household name', household.name)?.trim();
    if (!name || name === household.name) return;
    try {
      const updated = await requestApi<Household>(`/households/${household.id}`, { method: 'PATCH', body: JSON.stringify({ name }) });
      setHouseholds((current) => current.map((item) => item.id === updated.id ? updated : item));
      setMembers((current) => current.map((member) => member.householdId === updated.id ? { ...member, household: updated.name } : member));
      showNotice('Household updated');
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Household could not be updated');
    }
  }

  async function removeHousehold(household: Household) {
    if (isDemoSession) {
      showNotice('Household management requires the production API');
      return;
    }
    if (household.memberCount > 0) {
      showNotice('Move household members before deleting this household');
      return;
    }
    if (!window.confirm(`Delete the ${household.name} household?`)) return;
    try {
      await requestApi<{ success: true }>(`/households/${household.id}`, { method: 'DELETE' });
      setHouseholds((current) => current.filter((item) => item.id !== household.id));
      showNotice('Household deleted');
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Household could not be deleted');
    }
  }

  async function cancelBroadcast(broadcast: BroadcastRecord) {
    if (isDemoSession) {
      showNotice('Broadcast cancellation is available from the production API');
      return;
    }
    try {
      const saved = await requestApi<Parameters<typeof broadcastFromApi>[0]>(`/communications/broadcasts/${broadcast.id}/cancel`, { method: 'PATCH' });
      setBroadcastHistory((current) => current.map((item) => item.id === saved.id ? broadcastFromApi(saved) : item));
      showNotice('Broadcast cancelled');
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Broadcast could not be cancelled');
    }
  }

  async function retryBroadcast(broadcast: BroadcastRecord) {
    if (isDemoSession) {
      showNotice('Broadcast delivery retry is available from the production API');
      return;
    }
    try {
      const saved = await requestApi<Parameters<typeof broadcastFromApi>[0]>(`/communications/broadcasts/${broadcast.id}/retry`, { method: 'PATCH' });
      setBroadcastHistory((current) => current.map((item) => item.id === saved.id ? broadcastFromApi(saved) : item));
      showNotice('Failed recipients queued for retry; previously sent recipients will not be resent');
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Broadcast retry could not be queued');
    }
  }

  const selectedServiceDetails = serviceSchedules.find((service) => service.id === selectedService) ?? serviceSchedules[0];
  const selectedAttendanceRecord = attendanceRecords.find((record) => record.serviceId === selectedService && record.date === serviceDate);
  const displayedInPersonAttendance = attendanceBreakdownEdited
    ? inPersonAttendance
    : selectedAttendanceRecord ? selectedAttendanceRecord.inPerson ?? emptyAttendanceBreakdown() : inPersonAttendance;
  const displayedZoomAttendance = attendanceBreakdownEdited
    ? zoomAttendance
    : selectedAttendanceRecord ? selectedAttendanceRecord.zoom ?? emptyAttendanceBreakdown() : zoomAttendance;
  const attendanceCount = displayedInPersonAttendance.men + displayedInPersonAttendance.women + displayedInPersonAttendance.children
    + displayedZoomAttendance.men + displayedZoomAttendance.women + displayedZoomAttendance.children;
  const attendanceChartRecords = attendanceRecords
    .filter((record) => attendanceChartService === 'all' || record.serviceId === attendanceChartService)
    .sort((left, right) => left.date.localeCompare(right.date))
    .slice(-8);
  const attendanceChartMaximum = Math.max(10, Math.ceil(Math.max(...attendanceChartRecords.map((record) => record.count), 1) / 10) * 10);
  const attendanceChartLatest = attendanceChartRecords.at(-1);
  const attendanceChartPrevious = attendanceChartLatest && attendanceChartRecords
    .slice(0, -1)
    .reverse()
    .find((record) => record.serviceId === attendanceChartLatest.serviceId);
  const attendanceChartChange = attendanceChartLatest && attendanceChartPrevious && attendanceChartPrevious.count > 0
    ? Math.round(((attendanceChartLatest.count - attendanceChartPrevious.count) / attendanceChartPrevious.count) * 100)
    : null;
  const attendanceChartServiceName = attendanceChartService === 'all'
    ? 'All services'
    : serviceSchedules.find((service) => service.id === attendanceChartService)?.name ?? 'Attendance';
  const selectedServiceRecords = attendanceRecords.filter((record) => record.serviceId === selectedService).sort((left, right) => left.date.localeCompare(right.date));
  const trendRecords = selectedServiceRecords.slice(-8);
  const latestServiceRecord = selectedServiceRecords[selectedServiceRecords.length - 1];
  const previousServiceRecord = selectedServiceRecords[selectedServiceRecords.length - 2];
  const serviceAverage = selectedServiceRecords.length ? Math.round(selectedServiceRecords.reduce((sum, record) => sum + record.count, 0) / selectedServiceRecords.length) : 0;
  const trendChange = previousServiceRecord && latestServiceRecord ? Math.round(((latestServiceRecord.count - previousServiceRecord.count) / Math.max(previousServiceRecord.count, 1)) * 100) : 0;
  const trendMaximum = Math.max(10, Math.ceil(Math.max(...trendRecords.map((record) => record.count), 1) / 10) * 10);
  const trendGuides = [trendMaximum, Math.round(trendMaximum * 0.75), Math.round(trendMaximum * 0.5), Math.round(trendMaximum * 0.25)];
  const latestHistory = [...selectedServiceRecords].reverse().slice(0, 6);
  const isDemoSession = DEMO_MODE && session?.user.id === 'demo-admin';
  const reportRanges = reportDateRanges(reportPeriod, currentDate ?? new Date(0));
  const inDateRange = (record: GivingAdjustment, start: string, end: string) => record.date >= start && record.date <= end;
  const reportAdjustments = givingAdjustments.filter((record) => inDateRange(record, reportRanges.start, reportRanges.end));
  const previousGiving = givingAdjustments.filter((record) => inDateRange(record, reportRanges.previousStart, reportRanges.previousEnd));
  const reportCurrentTotal = reportAdjustments.reduce((sum, adjustment) => sum + adjustment.amount, 0);
  const previousReportTotal = previousGiving.reduce((sum, record) => sum + record.amount, 0);
  const productionFunds = [...new Set(givingAdjustments.map((record) => record.fund))].map((label, index) => ({
    label,
    total: reportAdjustments.filter((record) => record.fund === label).reduce((sum, record) => sum + record.amount, 0),
    tone: ['terracotta', 'sage', 'blue', 'gold'][index % 4],
  }));
  const reportFunds = productionFunds;
  const monthRange = reportDateRanges('monthly', currentDate ?? new Date(0));
  const currentMonthRecords = givingAdjustments.filter((record) => inDateRange(record, monthRange.start, monthRange.end));
  const givingDisplayRows = [...new Set(currentMonthRecords.map((record) => record.fund))].map((label, index) => {
      const total = currentMonthRecords.filter((record) => record.fund === label).reduce((sum, record) => sum + record.amount, 0);
      return {
        label,
        value: `GH₵ ${total.toLocaleString('en-GH')}`,
        total,
        share: Math.round((total / Math.max(givingTotal, 1)) * 100),
        tone: ['terracotta', 'sage', 'blue', 'gold'][index % 4],
      };
    });
  const reportChange = previousReportTotal > 0 ? Math.round(((reportCurrentTotal - previousReportTotal) / previousReportTotal) * 100) : 0;
  const currentReportDetails = reportDetails.find((detail) => detail.periodKey === reportRanges.key);
  const canReadMembers = ['administrator', 'elder'].includes(session?.user.role ?? '');
  const isAdministrator = session?.user.role === 'administrator';
  const canCheckIn = ['administrator', 'elder', 'deacon', 'ministry_leader'].includes(session?.user.role ?? '');

  const filteredMembers = members.filter((member) => `${member.name} ${member.group} ${member.status} ${member.household ?? ''}`.toLowerCase().includes(search.toLowerCase()));
  const audienceOptions = [...new Set(members.map((member) => member.group).filter((group) => group !== 'Not assigned'))];
  const audienceMembers = members.filter((member) => messageAudience === 'all' || member.group === messageAudience);
  const channelRecipientCounts: Record<CommunicationChannel, number> = {
    whatsapp: audienceMembers.filter((member) => !!member.phone && member.consentedChannels.includes('whatsapp')).length,
    sms: audienceMembers.filter((member) => !!member.phone && member.consentedChannels.includes('sms')).length,
    email: audienceMembers.filter((member) => !!member.email && member.consentedChannels.includes('email')).length,
  };
  const reachableMembers = audienceMembers.filter((member) => selectedChannels.some((channel) => {
    const hasContact = channel === 'email' ? !!member.email : !!member.phone;
    return hasContact && member.consentedChannels.includes(channel);
  }));
  const smsPreview = `${messageTitle}: ${messageBody}\nChurch of Christ, Lashibi`;

  function showNotice(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(''), 3200);
  }

  useEffect(() => {
    if (authStatus === 'unauthenticated') router.replace('/login');
  }, [authStatus, router]);

  async function signOut() {
    await logout();
    router.replace('/login');
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    if (modal === 'member') {
      const name = String(formData.get('name') ?? '').trim();
      const group = String(formData.get('group') ?? '').trim() || 'Not assigned';
      const role = String(formData.get('role') ?? '').trim() || 'Member';
      const status = String(formData.get('connection') ?? 'new_here');
      const householdId = String(formData.get('householdId') ?? '') || null;
      const phone = String(formData.get('phone') ?? '').trim();
      const email = String(formData.get('email') ?? '').trim();
      if (!name) return;
      const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
      try {
        const payload = {
          fullName: name,
          ministryGroup: group,
          role,
          status,
          householdId,
          phone: phone || undefined,
          email: email || undefined,
        };
        const demoMember = {
            name,
            role,
            group,
            status: memberStatusLabel(status),
            initials,
            color: 'blue',
            household: households.find((household) => household.id === householdId)?.name,
            phone: phone || undefined,
            email: email || undefined,
            consentedChannels: [],
          };
        if (editingMember) {
          const saved = isDemoSession
            ? (await saveOperationalRecord('/members', {}, { type: 'update-member', name: editingMember.name, member: { ...demoMember, consentedChannels: editingMember.consentedChannels } }), undefined)
            : await requestApi<Parameters<typeof memberFromApi>[0]>(`/members/${editingMember.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
          if (saved) {
            setMembers((current) => current.map((member, index) => member.id === saved.id ? memberFromApi(saved, index) : member));
            setHouseholds((current) => current.map((household) => ({
              ...household,
              memberCount: household.memberCount
                + (household.id === householdId ? 1 : 0)
                - (household.id === editingMember.householdId ? 1 : 0),
            })));
          }
        } else {
          const saved = await saveOperationalRecord('/members', payload, { type: 'add-member', member: demoMember }) as Parameters<typeof memberFromApi>[0] | undefined;
          if (saved) {
            setMembers((current) => [memberFromApi(saved, current.length), ...current]);
            if (householdId) setHouseholds((current) => current.map((household) => household.id === householdId ? { ...household, memberCount: household.memberCount + 1 } : household));
          }
        }
      } catch (error) {
        showNotice(error instanceof Error ? error.message : 'Member could not be saved');
        return;
      }
      setSearch('');
      showNotice(editingMember ? `${name} updated` : `${name} added to the directory`);
      setEditingMember(null);
    } else if (modal === 'giving') {
      const amount = Number(formData.get('amount'));
      const fund = String(formData.get('fund') ?? "Lord's Day Offering");
      const date = String(formData.get('date') ?? '') || new Date().toISOString().slice(0, 10);
      const method = String(formData.get('method') ?? '');
      const reference = String(formData.get('reference') ?? '');
      if (amount > 0 && date) {
        try {
          const saved = await saveOperationalRecord('/finance/giving', {
            fund, amount, date, paymentMethod: method, reference,
          }, {
            type: 'record-giving',
            adjustment: { fund, amount, date, method, reference, receivedBy: session?.user.name ?? session?.user.email },
          }) as GivingAdjustment | undefined;
          if (saved) {
            const adjustment = { ...saved, method: saved.method ?? saved.paymentMethod } as GivingAdjustment;
            setGivingAdjustments((current) => [...current, adjustment]);
            setGivingTotal((total) => total + amount);
          }
        } catch (error) {
          showNotice(error instanceof Error ? error.message : 'Contribution could not be saved');
          return;
        }
        showNotice('Contribution recorded for reconciliation');
      }
    } else if (modal === 'message') {
      showNotice('Message saved to the dispatch queue');
    }
    setModal(null);
  }

  function handleMemberFile(file: File | undefined) {
    if (!file) return;
    setImportFileName(file.name);
    if (file.size > 5 * 1024 * 1024) {
      setImportRows([]);
      setImportErrors(['The CSV file must be smaller than 5 MB.']);
      setImportOpen(true);
      return;
    }

    Papa.parse<Record<string, string>>(file, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (header) => header.trim().toLowerCase().replace(/[\s-]+/g, '_'),
      complete: (result) => {
        const errors = result.errors.map((error) => `CSV row ${(error.row ?? 0) + 2}: ${error.message}`);
        const fields = result.meta.fields ?? [];
        if (!fields.includes('full_name') && !fields.includes('name')) {
          errors.push('A required name column is missing. Use the template header “full_name”.');
          setImportRows([]);
          setImportErrors(errors);
          setImportOpen(true);
          return;
        }

        const seenNames = new Set(members.map((member) => member.name.trim().toLocaleLowerCase()));
        const parsedMembers: Member[] = [];
        if (result.data.length > 500) errors.push('Only the first 500 member rows can be imported at once.');
        result.data.slice(0, 500).forEach((row, index) => {
          const name = (row.full_name || row.name || '').trim();
          if (!name) {
            errors.push(`CSV row ${index + 2}: full_name is required.`);
            return;
          }
          const duplicateKey = name.toLocaleLowerCase();
          if (seenNames.has(duplicateKey)) {
            errors.push(`CSV row ${index + 2}: “${name}” is already in the directory or this file.`);
            return;
          }
          if (!isSupportedMemberStatus(row.status ?? '')) {
            errors.push(`CSV row ${index + 2}: unsupported connection status “${row.status}”.`);
            return;
          }
          seenNames.add(duplicateKey);
          parsedMembers.push({
            name,
            role: row.role?.trim() || 'Member',
            group: row.ministry_group?.trim() || row.group?.trim() || 'Not assigned',
            status: memberStatusLabel(memberStatusCode(row.status || 'new_here')),
            household: row.household?.trim() || undefined,
            phone: row.phone?.trim() || undefined,
            email: row.email?.trim() || undefined,
            consentedChannels: (['whatsapp', 'sms', 'email'] as CommunicationChannel[]).filter((channel) => ['yes', 'true', '1', 'opted-in'].includes((row[`${channel}_consent`] ?? '').trim().toLowerCase())),
            initials: name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase(),
            color: ['blue', 'gold', 'green', 'rose', 'lilac'][parsedMembers.length % 5],
          });
        });
        setImportRows(parsedMembers);
        setImportErrors(errors);
        setImportOpen(true);
      },
    });
  }

  async function confirmMemberImport() {
    if (importRows.length === 0) return;
    if (DEMO_MODE && session?.user.id === 'demo-admin') {
      try {
        await saveOperationalRecord('/members/import', {}, { type: 'import-members', members: importRows });
        setSearch('');
        setImportRows([]);
        setImportOpen(false);
        showNotice(`${importRows.length} members imported from ${importFileName}`);
      } catch (error) {
        showNotice(error instanceof Error ? error.message : 'Member import could not be saved');
      }
      return;
    }

    const imported: Member[] = [];
    const failures: string[] = [];
    const householdCache = new Map(households.map((household) => [household.name.toLocaleLowerCase(), household]));
    for (const [index, member] of importRows.entries()) {
      try {
        let householdId: string | null = null;
        if (member.household) {
          let household = householdCache.get(member.household.toLocaleLowerCase());
          if (!household) {
            const createdHousehold = await requestApi<Household>('/households', {
              method: 'POST',
              body: JSON.stringify({ name: member.household }),
            });
            household = createdHousehold;
            householdCache.set(member.household.toLocaleLowerCase(), createdHousehold);
            setHouseholds((current) => [...current, createdHousehold].sort((left, right) => left.name.localeCompare(right.name)));
          }
          householdId = household.id;
        }
        let saved = await requestApi<Parameters<typeof memberFromApi>[0]>('/members', {
          method: 'POST',
          body: JSON.stringify({
            fullName: member.name,
            ministryGroup: member.group,
            role: member.role,
            status: memberStatusCode(member.status),
            householdId,
            phone: member.phone,
            email: member.email,
          }),
        });
        for (const channel of member.consentedChannels) {
          try {
            saved = await requestApi<Parameters<typeof memberFromApi>[0]>(`/members/${saved.id}/consents/${channel}`, {
              method: 'POST',
              body: JSON.stringify({
                decision: 'opted_in',
                source: 'admin_recorded',
                evidenceReference: `CSV import: ${importFileName}`.slice(0, 500),
              }),
            });
          } catch (error) {
            failures.push(`Row ${index + 2} (${member.name}) consent for ${channel}: ${error instanceof Error ? error.message : 'could not be recorded'}`);
          }
        }
        imported.push(memberFromApi(saved, index));
        if (householdId) {
          setHouseholds((current) => current.map((item) => item.id === householdId ? { ...item, memberCount: item.memberCount + 1 } : item));
        }
      } catch (error) {
        failures.push(`Row ${index + 2} (${member.name}): ${error instanceof Error ? error.message : 'could not be imported'}`);
      }
    }
    setMembers((current) => [...imported, ...current]);
    setImportRows([]);
    setImportErrors((current) => [...current, ...failures]);
    setSearch('');
    const totalErrors = importErrors.length + failures.length;
    setImportOpen(totalErrors > 0);
    showNotice(totalErrors > 0
      ? `${imported.length} imported; ${totalErrors} row or consent issues need review`
      : `${imported.length} members imported from ${importFileName}`);
  }

  function downloadFinancialReport() {
    const reportPeriodLabel = reportRanges.label;
    const reportRows = [
      ['GraceFlow · Church of Christ, Lashibi'],
      ['Financial giving report', reportPeriodLabel],
      ['Compared with', reportRanges.previousLabel],
      [],
      ['Fund', 'Received (GH₵)', 'Share of total'],
      ...reportFunds.map((fund) => [fund.label, String(fund.total), `${Math.round((fund.total / Math.max(reportCurrentTotal, 1)) * 100)}%`]),
      ['Total received', String(reportCurrentTotal), '100%'],
      ...(currentReportDetails ? [
        ['Opening balance', String(currentReportDetails.openingBalance)],
        ['Closing cash', String(currentReportDetails.closingCash)],
        ['Closing bank', String(currentReportDetails.closingBank)],
        ['Finance notes', currentReportDetails.notes],
      ] : []),
      [],
      ['Status', isDemoSession ? 'Demo data · not for financial reporting' : 'Operational records · reconcile before presentation'],
    ];
    const file = new Blob([Papa.unparse(reportRows)], { type: 'text/csv;charset=utf-8' });
    const fileUrl = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = fileUrl;
    link.download = `graceflow-giving-report-${reportRanges.key}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
  }

  function chooseMessageKind(kind: 'program' | 'announcement') {
    setMessageKind(kind);
    if (kind === 'program') {
      setMessageTitle('This week at Church of Christ, Lashibi');
      setMessageBody('Wednesday · Bible Study · 6:30 pm\nFriday · Prayer Meeting · 6:30 pm\nSunday · Worship and Lord\'s Day offering · 9:00 am\n\nWe look forward to worshipping and serving together.');
    } else {
      setMessageTitle('Church announcement');
      setMessageBody('Write the announcement for the congregation here. Include the date, time, and contact person where helpful.');
    }
  }

  function toggleChannel(channel: CommunicationChannel) {
    setSelectedChannels((current) => current.includes(channel) ? current.filter((value) => value !== channel) : [...current, channel]);
  }

  async function queueBroadcast() {
    if (!messageTitle.trim() || !messageBody.trim() || selectedChannels.length === 0) {
      showNotice('Add a title, message, and at least one channel');
      return;
    }
    if (reachableMembers.length === 0) {
      showNotice('No opted-in members match this audience and channel selection');
      return;
    }
    if (scheduledAt && new Date(scheduledAt).getTime() <= (currentDate?.getTime() ?? 0)) {
      showNotice('Choose a future time to schedule this message');
      return;
    }
    const record: BroadcastRecord = {
      id: `local-${++broadcastSequence.current}`,
      title: messageTitle.trim(),
      audience: messageAudience === 'all' ? 'All opted-in members' : messageAudience,
      channels: [...selectedChannels],
      recipients: reachableMembers.length,
      recipientsByChannel: Object.fromEntries(selectedChannels.map((channel) => [channel, channelRecipientCounts[channel]])),
      status: scheduledAt ? 'Scheduled' : 'Queued',
      scheduledFor: scheduledAt || undefined,
      createdAt: new Date().toLocaleString('en-GH', { dateStyle: 'medium', timeStyle: 'short' }),
    };
    try {
      if (isDemoSession) {
        await saveOperationalRecord('/communications/broadcasts', {}, {
          type: 'queue-broadcast',
          broadcast: record,
        });
      } else {
        const saved = await requestApi<Parameters<typeof broadcastFromApi>[0]>('/communications/broadcasts', {
          method: 'POST',
          body: JSON.stringify({
            title: messageTitle.trim(),
            body: messageBody.trim(),
            kind: messageKind === 'program' ? 'weekly_program' : 'announcement',
            audienceType: messageAudience === 'all' ? 'all' : 'ministry_group',
            audienceValue: messageAudience === 'all' ? undefined : messageAudience,
            channels: selectedChannels,
            scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
          }),
        });
        setBroadcastHistory((current) => [broadcastFromApi(saved), ...current]);
      }
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Broadcast could not be queued');
      return;
    }
    setScheduledAt('');
    setMessageTitle('');
    setMessageBody('');
    showNotice(scheduledAt
      ? 'Broadcast scheduled for provider delivery by the API host'
      : 'Broadcast queued for provider delivery by the API host');
  }

  function selectSection(nextSection: Section) {
    setSection(nextSection);
    setMobileNavOpen(false);
    setSearch('');
  }

  function changeAttendanceService(serviceId: ServiceId) {
    const date = nextServiceDate(serviceId);
    setSelectedService(serviceId);
    setServiceDate(date);
    setAttendanceBreakdownEdited(false);
    setInPersonAttendance(emptyAttendanceBreakdown());
    setZoomAttendance(emptyAttendanceBreakdown());
  }

  function changeAttendanceDate(date: string) {
    setServiceDate(date);
    setAttendanceBreakdownEdited(false);
    setInPersonAttendance(emptyAttendanceBreakdown());
    setZoomAttendance(emptyAttendanceBreakdown());
  }

  async function recordServiceAttendance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!serviceDate) {
      showNotice('Choose a service date');
      return;
    }
    if (displayedInPersonAttendance.visitors > displayedInPersonAttendance.men + displayedInPersonAttendance.women + displayedInPersonAttendance.children
      || displayedZoomAttendance.visitors > displayedZoomAttendance.men + displayedZoomAttendance.women + displayedZoomAttendance.children) {
      showNotice('Visitors must be included in the men, women, or children counts');
      return;
    }
    if (selectedAttendanceRecord && !selectedAttendanceRecord.inPerson && selectedAttendanceRecord.count > 0 && attendanceCount === 0) {
      showNotice('This saved record has no breakdown. Enter the group and channel counts before updating it.');
      return;
    }
    if (attendanceCount > 10000) {
      showNotice('Combined service attendance cannot exceed 10,000');
      return;
    }
    const recordedWeekday = new Date(`${serviceDate}T12:00:00`).getDay();
    const expectedWeekday = selectedService === 'sunday' ? 0 : selectedService === 'wednesday' ? 3 : 5;
    if (recordedWeekday !== expectedWeekday) {
      showNotice(`Choose a ${selectedServiceDetails.weekday} date for this service`);
      return;
    }
    try {
      const saved = await saveOperationalRecord('/attendance', {
        serviceId: selectedService,
        date: serviceDate,
        count: attendanceCount,
        inPerson: displayedInPersonAttendance,
        zoom: displayedZoomAttendance,
      }, {
        type: 'record-attendance',
        record: { serviceId: selectedService, date: serviceDate, count: attendanceCount, inPerson: displayedInPersonAttendance, zoom: displayedZoomAttendance },
      }) as AttendanceRecord | undefined;
      if (saved) {
        setAttendanceRecords((current) => [...current.filter((record) => record.serviceId !== selectedService || record.date !== serviceDate), saved].sort((left, right) => left.date.localeCompare(right.date)));
      }
      if (selectedService === 'sunday') setAttendees(attendanceCount);
      setInPersonAttendance(emptyAttendanceBreakdown());
      setZoomAttendance(emptyAttendanceBreakdown());
      setAttendanceBreakdownEdited(false);
      showNotice(`${attendanceCount} attendees saved for ${selectedServiceDetails.name}`);
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Attendance could not be saved');
    }
  }

  async function saveFinancialReportDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const openingBalance = Number(reportOpeningBalance);
    const closingCash = Number(reportClosingCash);
    const closingBank = Number(reportClosingBank);
    if (![openingBalance, closingCash, closingBank].every((amount) => Number.isFinite(amount) && amount >= 0)) {
      showNotice('Enter valid non-negative cash and bank balances');
      return;
    }
    try {
      const saved = await saveOperationalRecord('/finance/report-details', {
        periodKey: reportRanges.key,
        openingBalance,
        closingCash,
        closingBank,
        notes: reportNotes,
      }, {
        type: 'save-financial-report-details',
        details: {
          periodKey: reportRanges.key,
          openingBalance,
          closingCash,
          closingBank,
          reviewedBy: session?.user.name ?? session?.user.email ?? '',
          notes: reportNotes,
        },
      }) as FinancialReportDetail | undefined;
      if (saved) {
        setReportDetails((current) => [...current.filter((detail) => detail.periodKey !== saved.periodKey), saved]);
      } else {
        const detail: FinancialReportDetail = {
          periodKey: reportRanges.key,
          openingBalance,
          closingCash,
          closingBank,
          notes: reportNotes,
        };
        setReportDetails((current) => [...current.filter((item) => item.periodKey !== detail.periodKey), detail]);
      }
      setReportOpeningBalance('');
      setReportClosingCash('');
      setReportClosingBank('');
      setReportNotes('');
      showNotice('Financial report balances saved');
    } catch (error) {
      showNotice(error instanceof Error ? error.message : 'Financial report details could not be saved');
    }
  }

  return authStatus !== 'authenticated' || !session ? (
    <main className="auth-loading" aria-live="polite">Checking your secure session…</main>
  ) : (
      <div className="app-shell">
      <aside className={`sidebar ${mobileNavOpen ? 'mobile-open' : ''}`}>
        <div className="brand"><span className="brand-mark"><Church size={20} strokeWidth={1.8} /></span><span className="brand-copy"><strong>graceflow</strong><small>CHURCH MANAGEMENT</small></span><button className="icon-button mobile-close" onClick={() => setMobileNavOpen(false)} aria-label="Close menu"><X size={19} /></button></div>
        <div className="church-switcher"><span className="church-avatar"><Church size={16} /></span><span><strong>Church of Christ</strong><small>Lashibi congregation</small></span><ChevronDown size={15} /></div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">{navigation.filter(({ label }) => (label !== 'People' && label !== 'Messages') || canReadMembers).map(({ label, icon: Icon }) => <button key={label} onClick={() => selectSection(label)} className={`nav-link ${section === label ? 'selected' : ''}`}><Icon size={18} strokeWidth={1.8} /><span>{label}</span></button>)}</nav>
        {!isDemoSession && canCheckIn && <Link className="nav-link" href="/check-in"><Check size={18} strokeWidth={1.8} /><span>Individual check-in</span></Link>}
        {!isDemoSession && isAdministrator && <Link className="nav-link" href="/admin/users"><Settings2 size={18} strokeWidth={1.8} /><span>Accounts & roles</span></Link>}
        <div className="nav-label ministry-label">YOUR MINISTRY</div>
        <button className="nav-link ministry-link" onClick={() => { selectSection('Attendance'); showNotice('Showing ministry attendance'); }}><HeartHandshake size={18} strokeWidth={1.8} /><span>Care & Support</span></button>
        <button className="nav-link ministry-link" onClick={() => { selectSection('People'); showNotice('Showing ministry members'); }}><Baby size={18} strokeWidth={1.8} /><span>Youth Ministry</span></button>
        <div className="sidebar-bottom">
          <div className="privacy-card"><span className="privacy-icon"><ShieldCheck size={16} /></span><div><strong>Privacy matters</strong><p>Pastoral care notes are only visible to approved leaders.</p></div></div>
          <button className="profile-row" onClick={() => void signOut()} title="Sign out"><span className="avatar profile-avatar">{session.user.email.slice(0, 2).toUpperCase()}</span><span><strong>{session.user.email}</strong><small>{session.user.role.replace('_', ' ')}</small></span><Settings2 size={17} /></button>
        </div>
      </aside>

      {mobileNavOpen && <button className="mobile-scrim" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" />}

      {importOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setImportOpen(false); }}><section className="modal import-modal" role="dialog" aria-modal="true" aria-labelledby="import-title"><div className="modal-heading"><span className="modal-icon"><FileSpreadsheet size={20} /></span><button className="icon-button" onClick={() => setImportOpen(false)} aria-label="Close import preview"><X size={19} /></button></div><div className="section-kicker">MEMBER REGISTRATION</div><h2 id="import-title">Review member import</h2><p className="import-description">{importFileName} · Check the valid rows before adding them to the directory.</p><div className="import-summary"><span>{importRows.length} valid member{importRows.length === 1 ? '' : 's'}</span>{importErrors.length > 0 && <span className="has-errors">{importErrors.length} row{importErrors.length === 1 ? '' : 's'} skipped</span>}</div>{importRows.length > 0 ? <div className="import-preview">{importRows.slice(0, 8).map((member, index) => <div className="import-preview-row" key={`${member.name}-${index}`}><strong>{member.name}</strong><span>{member.group}{member.household ? ` · ${member.household}` : ''}</span></div>)}{importRows.length > 8 && <div className="import-preview-row">+ {importRows.length - 8} more valid rows</div>}</div> : <div className="empty-state">No valid member rows found.</div>}{importErrors.length > 0 && <ul className="import-error-list">{importErrors.slice(0, 8).map((error, index) => <li key={`${error}-${index}`}>{error}</li>)}{importErrors.length > 8 && <li>+ {importErrors.length - 8} more issues</li>}</ul>}<a className="import-template-link" href={`data:text/csv;charset=utf-8,${encodeURIComponent(memberCsvTemplate)}`} download="graceflow-member-template.csv"><Download size={13} /> Download CSV template</a><div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setImportOpen(false)}>Cancel</button><button type="button" className="primary-button" disabled={importRows.length === 0} onClick={confirmMemberImport}><Upload size={15} /> Import {importRows.length} members</button></div></section></div>}

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-button mobile-menu" onClick={() => setMobileNavOpen(true)} aria-label="Open menu"><Menu size={20} /></button><div className="breadcrumb">GraceFlow <span>/</span> <strong>{section}</strong></div></div>
          <div className="topbar-right"><span className="today-label"><CalendarDays size={15} /> {todayLabel}</span><button className="icon-button notification-button" aria-label="Notifications" onClick={() => showNotice('You are all caught up')}><Bell size={18} /><i /></button><span className="topbar-avatar">{session.user.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span></div>
        </header>

        <div className="page-content">
          {operationalDataError && <div className="report-notice" role="alert"><CircleAlert size={18} /><div><strong>Operational data is unavailable</strong><span>{operationalDataError}</span></div></div>}
          {section === 'Overview' && <>
            <section className="welcome-row"><div><div className="eyebrow"><span className="live-dot" />{todayLabel.toUpperCase()}</div><h1>{greeting}, {displayName} <span>☀</span></h1><p>Here’s the heart of your congregation this week.</p></div>{isAdministrator && <button className="primary-button" onClick={() => { setEditingMember(null); setModal('member'); }}><Plus size={17} /> Add a member</button>}</section>
            <section className="metric-grid" aria-label="Congregation overview">
              <MetricCard label="People in your care" value={String(members.length)} note="member records" change="total" icon={UsersRound} tone="metric-terracotta" />
              <MetricCard label="Sunday attendance" value={String(attendees)} note="latest recorded service" change="headcount" icon={CalendarCheck2} tone="metric-sage" />
              <MetricCard label="Free-will giving" value={`GH₵ ${givingTotal.toLocaleString('en-GH')}`} note="this month" change={`${reportChange >= 0 ? '+' : ''}${reportChange}%`} icon={HandCoins} tone="metric-blue" />
              <MetricCard label="People to follow up" value={String(members.filter((member) => member.status === 'Needs a visit').length)} note="need a caring touch" change="directory" icon={HeartHandshake} tone="metric-gold" direction="down" />
            </section>

            <section className="dashboard-grid">
              <article className="panel attendance-panel">
                <div className="panel-heading"><div><div className="section-kicker">GATHERING TOGETHER</div><h2>{attendanceChartServiceName}</h2></div><label className="chart-service-control"><span>Service</span><select aria-label="Filter attendance chart by service" value={attendanceChartService} onChange={(event) => setAttendanceChartService(event.target.value as AttendanceChartService)}><option value="all">All services</option>{serviceSchedules.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}</select></label></div>
                <div className="chart-summary"><strong>{attendanceChartLatest?.count ?? 0}</strong><span>{attendanceChartLatest ? `people at latest ${serviceSchedules.find((service) => service.id === attendanceChartLatest.serviceId)?.name ?? 'service'}` : 'people at latest recorded service'}</span>{attendanceChartChange !== null && <span className={`chart-change ${attendanceChartChange < 0 ? 'negative' : ''}`}>{attendanceChartChange >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}{attendanceChartChange}%</span>}</div>
                <div className="bar-chart" role="img" aria-label={`${attendanceChartServiceName} attendance trend: ${attendanceChartRecords.map((record) => `${record.date} ${serviceSchedules.find((service) => service.id === record.serviceId)?.name} ${record.count}`).join(', ') || 'no recorded services'}`}>
                  <div className="chart-guides"><span>{attendanceChartMaximum}</span><span>{Math.round(attendanceChartMaximum * 0.75)}</span><span>{Math.round(attendanceChartMaximum * 0.5)}</span><span>{Math.round(attendanceChartMaximum * 0.25)}</span></div>
                  <div className="bars" style={{ gridTemplateColumns: `repeat(${Math.max(attendanceChartRecords.length, 1)}, minmax(0, 1fr))` }}>{attendanceChartRecords.map((record, index) => <div className="bar-column" key={record.id ?? `${record.serviceId}-${record.date}`}><div className={`bar bar-${record.serviceId} ${index === attendanceChartRecords.length - 1 ? 'bar-current' : ''}`} style={{ height: record.count === 0 ? '0%' : `${Math.max(4, (record.count / attendanceChartMaximum) * 100)}%` }} title={`${record.count} attendees`} /><span>{new Date(`${record.date}T12:00:00`).toLocaleDateString('en-GH', { month: 'short', day: 'numeric' })}</span></div>)}{attendanceChartRecords.length === 0 && <div className="empty-state">No attendance has been recorded for this service.</div>}</div>
                </div>
                <div className="attendance-foot"><span className="attendance-legend">{attendanceChartService === 'all' ? serviceSchedules.map((service) => <span key={service.id}><i className={`legend-dot legend-${service.id}`} />{service.name.replace(/ (Worship|Bible Study|Prayer Meeting)$/, '')}</span>) : <span><i className={`legend-dot legend-${attendanceChartService}`} />Service headcount</span>}</span><button onClick={() => selectSection('Attendance')}>View attendance <ArrowUpRight size={14} /></button></div>
              </article>

              <article className="panel giving-panel"><div className="panel-heading"><div><div className="section-kicker">GIVING WITH JOY</div><h2>Offering overview</h2></div><button className="icon-button panel-more" onClick={() => selectSection('Giving')} aria-label="Open giving"><ChevronDown size={18} /></button></div><div className="giving-total"><strong>GH₵ {givingTotal.toLocaleString('en-GH')}</strong><span>This month <b>{reportChange >= 0 ? '+' : ''}{reportChange}%</b></span></div><div className="giving-breakdown">{givingDisplayRows.map((row) => <div className="giving-row" key={row.label}><div className="giving-row-label"><span className={`giving-dot ${row.tone}`} />{row.label}<strong>{row.value}</strong></div><div className="giving-track"><span className={row.tone} style={{ width: `${row.share}%` }} /></div></div>)}{givingDisplayRows.length === 0 && <div className="empty-state">No contributions have been recorded for this month.</div>}</div><button className="text-action" onClick={() => selectSection('Giving')}>Open reconciliation <ArrowUpRight size={14} /></button></article>

              <article className="panel members-panel"><div className="panel-heading"><div><div className="section-kicker">YOUR COMMUNITY</div><h2>Recently connected</h2></div><button className="text-action" onClick={() => selectSection('People')}>All people <ArrowUpRight size={14} /></button></div><MemberTable members={members.slice(0, 4)} emptyMessage="No members have been added yet." /></article>

              <article className="panel activity-panel"><div className="panel-heading"><div><div className="section-kicker">ACTIVITY</div><h2>Community activity</h2></div></div><div className="empty-state">Activity summaries will appear here when the audit history view is available.</div><div className="activity-note"><ShieldCheck size={15} /><span>Changes to protected records are logged by the API.</span></div></article>
            </section>

            <section className="bottom-row"><div className="service-strip"><span className="service-icon"><Church size={19} /></span><div><strong>Next gathering</strong><span>Sunday worship · 9:00 am · Main auditorium</span></div><span className="service-status"><span /> This Sunday</span><button className="icon-button" onClick={() => selectSection('Attendance')} aria-label="View service attendance"><ArrowUpRight size={17} /></button></div><div className="offline-indicator"><span className="offline-dot" /><span>All changes saved · Last synced just now</span></div></section>
          </>}

          {section === 'People' && canReadMembers && <section className="section-view">
            <div className="section-view-heading">
              <div><div className="eyebrow"><span className="live-dot" />YOUR CONGREGATION</div><h1>People & households</h1><p>Care for the people who make this congregation home.</p></div>
              <div className="member-actions">
                <a className="secondary-button template-link" href={`data:text/csv;charset=utf-8,${encodeURIComponent(memberCsvTemplate)}`} download="graceflow-member-template.csv"><Download size={15} /> Template</a>
                <label className="secondary-button upload-button"><Upload size={15} /> Import CSV<input type="file" accept=".csv,text/csv" onChange={(event) => handleMemberFile(event.currentTarget.files?.[0])} /></label>
                {isAdministrator && <button className="primary-button" onClick={() => { setEditingMember(null); setModal('member'); }}><Plus size={17} /> Add a member</button>}
                {isAdministrator && <button className="secondary-button" onClick={() => void createHousehold()}><Plus size={15} /> New household</button>}
              </div>
            </div>
            <div className="panel people-panel">
              <div className="people-toolbar"><div className="search-box"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search people or ministries" aria-label="Search people or ministries" /></div><button className="select-button" onClick={() => showNotice('Showing all connection statuses')}>All connections <ChevronDown size={15} /></button><span className="results-count">{filteredMembers.length} shown</span></div>
              <MemberTable members={filteredMembers} onEdit={isAdministrator ? (member) => { setEditingMember(member); setModal('member'); } : undefined} />
            </div>
            {isAdministrator && <article className="panel people-panel">
              <div className="panel-heading"><div><div className="section-kicker">HOUSEHOLD RECORDS</div><h2>Households</h2></div><span className="results-count">{households.length} total</span></div>
              {households.length > 0 ? households.map((household) => <div className="midweek-history-row" key={household.id}>
                <span className="history-calendar"><UsersRound size={16} /></span>
                <span className="history-date"><strong>{household.name}</strong><small>{household.memberCount} member{household.memberCount === 1 ? '' : 's'}</small></span>
                <button className="text-action" onClick={() => void renameHousehold(household)}>Rename</button>
                <button className="text-action" disabled={household.memberCount > 0} onClick={() => void removeHousehold(household)}>Delete</button>
              </div>) : <div className="empty-state">No households have been created yet.</div>}
            </article>}
            <div className="privacy-banner"><ShieldCheck size={19} /><div><strong>Pastoral care is protected</strong><span>Private notes are restricted to designated elders and spiritual leaders.</span></div></div>
          </section>}
          {section === 'Reports' && (
            <section className="section-view report-view">
              <div className="section-view-heading">
                <div><div className="eyebrow"><span className="live-dot" />FINANCIAL ACCOUNTABILITY</div><h1>Giving reports</h1><p>Clear summaries to share with the congregation.</p></div>
                <div className="report-actions"><button className="secondary-button" onClick={downloadFinancialReport}><Download size={15} /> Export CSV</button><button className="primary-button" onClick={() => window.print()}><Printer size={15} /> Print / Save PDF</button></div>
              </div>

              <div className="report-notice"><CircleAlert size={18} /><div><strong>{isDemoSession ? 'Demo figures for exploration only' : 'Reconcile before approval or presentation'}</strong><span>{isDemoSession ? 'Demo records are fictional and must not be used for financial decisions.' : 'Confirm cash counts, bank deposits, and approvals before sharing a financial report with members.'}</span></div></div>

              <div className="report-toolbar">
                <div className="report-period-control" role="group" aria-label="Report period">
                  {(['monthly', 'quarterly', 'yearly'] as ReportPeriod[]).map((period) => <button key={period} aria-pressed={reportPeriod === period} className={reportPeriod === period ? 'active' : ''} onClick={() => { setReportPeriod(period); setReportOpeningBalance(''); setReportClosingCash(''); setReportClosingBank(''); setReportNotes(''); }}>{period === 'monthly' ? 'Monthly' : period === 'quarterly' ? 'Quarterly' : 'Yearly'}</button>)}
                </div>
                <span className="report-period-label">{reportRanges.label}</span>
              </div>

              <div className="metric-grid compact-grid report-metrics">
                <MetricCard label="Giving received" value={`GH₵ ${reportCurrentTotal.toLocaleString('en-GH')}`} note="across all free-will funds" change={`${reportChange >= 0 ? '+' : ''}${reportChange}%`} icon={HandCoins} tone="metric-terracotta" direction={reportChange >= 0 ? 'up' : 'down'} />
                <MetricCard label="Compared with" value={`GH₵ ${previousReportTotal.toLocaleString('en-GH')}`} note={reportRanges.previousLabel} change="previous period" icon={Activity} tone="metric-blue" />
                <MetricCard label="Gift records" value={String(reportAdjustments.length)} note="individual contributions" change="period to date" icon={WalletCards} tone="metric-sage" />
                <MetricCard label="Special donations" value={`GH₵ ${reportFunds.filter((fund) => fund.label !== "Lord's Day Offering").reduce((sum, fund) => sum + fund.total, 0).toLocaleString('en-GH')}`} note="benevolence, mission & building" change="designated funds" icon={HeartHandshake} tone="metric-gold" />
              </div>

              <div className="report-layout">
                <article className="panel report-funds-panel">
                  <div className="panel-heading"><div><div className="section-kicker">GIVING BY FUND</div><h2>{reportRanges.label}</h2></div><span className="report-currency">Ghana cedis · GH₵</span></div>
                  <div className="report-fund-list">{reportFunds.map((fund) => {
                    const share = Math.round((fund.total / Math.max(reportCurrentTotal, 1)) * 100);
                    return <div className="report-fund-row" key={fund.label}><div className="report-fund-heading"><span className={`giving-dot ${fund.tone}`} /><strong>{fund.label}</strong><strong>GH₵ {fund.total.toLocaleString('en-GH')}</strong><span>{share}%</span></div><div className="giving-track"><span className={fund.tone} style={{ width: `${share}%` }} /></div></div>;
                  })}</div>
                  <div className="report-total-row"><span>Total received</span><strong>GH₵ {reportCurrentTotal.toLocaleString('en-GH')}</strong></div>
                  <div className="freewill-note"><HandHeart size={17} /><span>Free-will offerings and designated special gifts. No required percentage.</span></div>
                </article>
                <article className="panel report-comparison-panel">
                  <div className="section-kicker">PERIOD COMPARISON</div><h2>Giving over time</h2>
                  <div className="comparison-bars"><div><span>{reportRanges.previousLabel}</span><div className="comparison-track"><i style={{ width: `${Math.min(100, (previousReportTotal / Math.max(reportCurrentTotal, previousReportTotal, 1)) * 100)}%` }} /></div><strong>GH₵ {previousReportTotal.toLocaleString('en-GH')}</strong></div><div><span>{reportRanges.label}</span><div className="comparison-track current"><i style={{ width: `${Math.min(100, (reportCurrentTotal / Math.max(reportCurrentTotal, previousReportTotal, 1)) * 100)}%` }} /></div><strong>GH₵ {reportCurrentTotal.toLocaleString('en-GH')}</strong></div></div>
                  <div className={`comparison-change ${reportChange >= 0 ? 'positive' : 'negative'}`}>{reportChange >= 0 ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}{Math.abs(reportChange)}% compared with {reportRanges.previousLabel}</div>
                  <p className="report-explainer">Share the period summary after the finance team has reconciled every contribution and approved the totals.</p>
                </article>
              </div>

              <form className="panel report-detail-form" onSubmit={saveFinancialReportDetails}>
                <div className="panel-heading"><div><div className="section-kicker">PERIOD CLOSE</div><h2>Cash and bank reconciliation</h2></div></div>
                <p>Save the opening balance, counted cash, bank closing balance, and reviewer notes for {reportRanges.label}.</p>
                {currentReportDetails && <div className="report-saved-summary" role="status">
                  <span>Saved balances: Opening GH₵ {currentReportDetails.openingBalance.toLocaleString('en-GH')} · Cash GH₵ {currentReportDetails.closingCash.toLocaleString('en-GH')} · Bank GH₵ {currentReportDetails.closingBank.toLocaleString('en-GH')}</span>
                  <button type="button" className="text-action" onClick={() => {
                    setReportOpeningBalance(String(currentReportDetails.openingBalance));
                    setReportClosingCash(String(currentReportDetails.closingCash));
                    setReportClosingBank(String(currentReportDetails.closingBank));
                    setReportNotes(currentReportDetails.notes);
                  }}>Load saved values to edit</button>
                </div>}
                <div className="attendance-form-grid">
                  <label>Opening balance (GH₵)<input type="number" min="0" step="0.01" value={reportOpeningBalance} onChange={(event) => setReportOpeningBalance(event.target.value)} required /></label>
                  <label>Closing cash (GH₵)<input type="number" min="0" step="0.01" value={reportClosingCash} onChange={(event) => setReportClosingCash(event.target.value)} required /></label>
                  <label>Closing bank (GH₵)<input type="number" min="0" step="0.01" value={reportClosingBank} onChange={(event) => setReportClosingBank(event.target.value)} required /></label>
                </div>
                <label>Reconciliation notes<textarea value={reportNotes} onChange={(event) => setReportNotes(event.target.value)} maxLength={2000} rows={3} /></label>
                {currentReportDetails && <p className="attendance-form-note">Last saved by {currentReportDetails.reviewedBy?.fullName ?? 'a finance reviewer'}.</p>}
                <button className="primary-button" type="submit"><Check size={16} /> Save period close</button>
              </form>

              <div className="report-signoff"><ShieldCheck size={16} /><span>For member presentation: include the reporting period, fund totals, reconciled cash and bank balances, and finance-team approval.</span></div>
            </section>
          )}

          {section === 'Attendance' && (
            <section className="section-view">
              <div className="section-view-heading">
                <div><div className="eyebrow"><span className="live-dot" />SERVICE RECORDS</div><h1>Service attendance</h1><p>Record service totals by in-person and Zoom attendance.</p></div>
                {canCheckIn && !isDemoSession && <Link className="secondary-button" href="/check-in"><UsersRound size={15} /> Individual & family check-in</Link>}
              </div>
              <form className="panel attendance-entry-panel" onSubmit={recordServiceAttendance}>
                <div className="panel-heading"><div><div className="section-kicker">MANUAL HEADCOUNT</div><h2>Record service attendance</h2></div><span className="checked-in-tag"><span /> Count only</span></div>
                <div className="attendance-form-grid">
                  <label>Service<select value={selectedService} onChange={(event) => changeAttendanceService(event.target.value as ServiceId)}>{serviceSchedules.map((service) => <option key={service.id} value={service.id}>{service.name} · {service.time}</option>)}</select></label>
                  <label>Service date<input type="date" value={serviceDate} onChange={(event) => changeAttendanceDate(event.target.value)} required /></label>
                  <label>Total people present<output className="attendance-total">{attendanceCount}</output></label>
                  <button className="primary-button attendance-submit" type="submit"><Check size={16} /> Save attendance</button>
                </div>
                <div className="attendance-breakdowns">
                  <AttendanceBreakdownFields title="In-person" value={displayedInPersonAttendance} onChange={(field, value) => { setAttendanceBreakdownEdited(true); setInPersonAttendance((current) => ({ ...current, [field]: value })); }} />
                  <AttendanceBreakdownFields title="Zoom" value={displayedZoomAttendance} onChange={(field, value) => { setAttendanceBreakdownEdited(true); setZoomAttendance((current) => ({ ...current, [field]: value })); }} />
                </div>
                <p className="attendance-form-note"><ShieldCheck size={14} /> Visitors are a subset of the group counts. Re-entering a service/date updates its record. Use individual check-in to manage member arrivals and authorized family pickup.</p>
              </form>
              <div className="metric-grid compact-grid">
                <MetricCard label="Sunday attendance" value={String(attendees)} note="latest recorded service" change="headcount" icon={UsersRound} tone="metric-sage" />
                <MetricCard label="Gatherings recorded" value={String(attendanceRecords.length)} note="all service sessions" change="dated records" icon={CalendarCheck2} tone="metric-blue" />
                <MetricCard label="Wednesday meetings" value={String(attendanceRecords.filter((record) => record.serviceId === 'wednesday').length)} note="Bible study" change="recorded" icon={Activity} tone="metric-terracotta" />
                <MetricCard label="Friday meetings" value={String(attendanceRecords.filter((record) => record.serviceId === 'friday').length)} note="prayer meeting" change="recorded" icon={CalendarDays} tone="metric-gold" />
              </div>
              <article className="panel midweek-history-panel">
                <div className="panel-heading"><div><div className="section-kicker">ATTENDANCE LOG</div><h2>Recent services</h2></div><span className="results-count">{attendanceRecords.length} total</span></div>
                <div className="midweek-history-list">
                  {[...attendanceRecords].sort((left, right) => right.date.localeCompare(left.date)).slice(0, 10).map((record) => {
                    const service = serviceSchedules.find((item) => item.id === record.serviceId);
                    return <div className="midweek-history-row" key={`${record.serviceId}-${record.date}`}><span className="history-calendar"><CalendarDays size={16} /></span><span className="history-date"><strong>{new Date(`${record.date}T12:00:00`).toLocaleDateString('en-GH', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</strong><small>{service?.name}</small>{record.inPerson && record.zoom && <small>In-person {countedPeople(record.inPerson)} · Zoom {countedPeople(record.zoom)}</small>}</span><strong className="history-count">{record.count}<small>present</small></strong></div>;
                  })}
                  {attendanceRecords.length === 0 && <div className="empty-state">No services have been recorded yet.</div>}
                </div>
                <div className="local-data-note"><span className="offline-dot" /> {isDemoSession ? 'Demo records are held by the local trial server.' : 'Attendance is stored in the church database.'}</div>
              </article>
            </section>
          )}

          {section === 'Giving' && (
            <section className="section-view">
              <div className="section-view-heading">
                <div><div className="eyebrow"><span className="live-dot" />STEWARDSHIP</div><h1>Giving & reconciliation</h1><p>Clear records for free-will offerings and special gifts.</p></div>
                <button className="primary-button" onClick={() => setModal('giving')}><Plus size={17} /> Record contribution</button>
              </div>
              <div className="metric-grid compact-grid">
                <MetricCard label="Received this month" value={`GH₵ ${givingTotal.toLocaleString('en-GH')}`} note="from recorded contributions" change={`${reportChange >= 0 ? '+' : ''}${reportChange}%`} icon={HandCoins} tone="metric-terracotta" />
                <MetricCard label="Contributions logged" value={String(currentMonthRecords.length)} note="this month" change="individual records" icon={WalletCards} tone="metric-gold" />
                <MetricCard label="Cash + bank close" value={currentReportDetails ? `GH₵ ${(currentReportDetails.closingCash + currentReportDetails.closingBank).toLocaleString('en-GH')}` : 'Not entered'} note="current reporting period" change={currentReportDetails ? 'saved' : 'needs review'} icon={Activity} tone="metric-sage" />
                <MetricCard label="Designated gifts" value={`GH₵ ${reportFunds.filter((fund) => fund.label !== "Lord's Day Offering").reduce((sum, fund) => sum + fund.total, 0).toLocaleString('en-GH')}`} note="special funds" change="period to date" icon={HeartHandshake} tone="metric-blue" />
              </div>
              <div className="giving-layout">
                <article className="panel fund-panel">
                  <div className="panel-heading"><div><div className="section-kicker">THIS MONTH</div><h2>Giving by fund</h2></div><span className="report-period-label">{monthRange.label}</span></div>
                  <div className="fund-list">{givingDisplayRows.map((row) => <div className="fund-row" key={row.label}><div className="fund-name"><span className={`giving-dot ${row.tone}`} /><strong>{row.label}</strong><span>{row.share}% of total</span></div><strong>{row.value}</strong><div className="giving-track"><span className={row.tone} style={{ width: `${row.share}%` }} /></div></div>)}
                    {givingDisplayRows.length === 0 && <div className="empty-state">No contributions have been recorded for this period.</div>}
                  </div>
                  <div className="freewill-note"><HandHeart size={17} /><span>Given freely, with gratitude. No required percentage.</span></div>
                </article>
                <article className="panel reconciliation-panel">
                  <div className="section-kicker">PERIOD CLOSE</div><h2>Cash and bank reconciliation</h2>
                  {currentReportDetails ? <>
                    <div className="recon-amount">GH₵ {(currentReportDetails.closingCash + currentReportDetails.closingBank).toLocaleString('en-GH')}</div>
                    <p>Closing balances saved for {monthRange.label}.</p>
                    <div className="recon-status"><span className="recon-check"><Check size={13} /></span><span>Closing cash</span><strong>GH₵ {currentReportDetails.closingCash.toLocaleString('en-GH')}</strong></div>
                    <div className="recon-status"><span className="recon-check"><Check size={13} /></span><span>Closing bank</span><strong>GH₵ {currentReportDetails.closingBank.toLocaleString('en-GH')}</strong></div>
                  </> : <p>No period close has been saved yet. Enter cash and bank balances in Reports.</p>}
                  <button className="primary-button full-button" onClick={() => selectSection('Reports')}>Review report details <ArrowUpRight size={16} /></button>
                </article>
              </div>
            </section>
          )}

          {section === 'Messages' && canReadMembers && <section className="section-view">
            <div className="section-view-heading"><div><div className="eyebrow"><span className="live-dot" />CHURCH COMMUNICATION</div><h1>Weekly messages</h1><p>Prepare the program outline or an announcement for opted-in members.</p></div></div>
            <div className="message-provider-note"><CircleAlert size={16} /><span>{isDemoSession ? 'Demo broadcasts are stored in memory only.' : 'Consent-filtered broadcasts are queued for background delivery by the API host. Configure Twilio and Resend credentials; delivery failures are shown in the queue and can be retried.'}</span></div>
            <div className="message-workspace">
              <article className="panel message-composer">
                <div className="panel-heading"><div><div className="section-kicker">NEW BROADCAST</div><h2>Compose a message</h2></div><span className="draft-tag">Draft</span></div>
                <div className="message-kind-control" role="group" aria-label="Message type"><button className={messageKind === 'program' ? 'active' : ''} aria-pressed={messageKind === 'program'} onClick={() => chooseMessageKind('program')}><CalendarDays size={15} /> Weekly program</button><button className={messageKind === 'announcement' ? 'active' : ''} aria-pressed={messageKind === 'announcement'} onClick={() => chooseMessageKind('announcement')}><MessageSquareText size={15} /> Announcement</button></div>
                <label className="message-field">Message title<input value={messageTitle} onChange={(event) => setMessageTitle(event.target.value)} maxLength={100} /></label>
                <label className="message-field">Program outline / announcement<textarea value={messageBody} onChange={(event) => setMessageBody(event.target.value)} rows={7} maxLength={1500} /></label>
                <div className="message-field"><span className="message-field-label">Audience</span><select className="message-select" value={messageAudience} onChange={(event) => setMessageAudience(event.target.value)}><option value="all">All members</option>{audienceOptions.map((group) => <option key={group} value={group}>{group}</option>)}</select><small>Only members who have consented to a selected channel are included.</small></div>
                <div className="message-field"><span className="message-field-label">Delivery channels</span><div className="channel-options"><label className="channel-option"><input type="checkbox" checked={selectedChannels.includes('whatsapp')} onChange={() => toggleChannel('whatsapp')} /><span className="channel-option-icon whatsapp"><MessageCircle size={16} /></span><span className="channel-option-copy"><strong>WhatsApp</strong><small>{channelRecipientCounts.whatsapp} opted-in</small></span></label><label className="channel-option"><input type="checkbox" checked={selectedChannels.includes('sms')} onChange={() => toggleChannel('sms')} /><span className="channel-option-icon sms"><MessageSquareText size={16} /></span><span className="channel-option-copy"><strong>SMS</strong><small>{channelRecipientCounts.sms} opted-in</small></span></label><label className="channel-option"><input type="checkbox" checked={selectedChannels.includes('email')} onChange={() => toggleChannel('email')} /><span className="channel-option-icon email"><Send size={15} /></span><span className="channel-option-copy"><strong>Email</strong><small>{channelRecipientCounts.email} opted-in</small></span></label></div></div>
                <label className="message-field schedule-field"><span className="message-field-label"><CalendarClock size={14} /> Schedule (optional)</span><input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} /><small>Leave blank to add this broadcast to the local queue.</small></label>
                <div className="message-queue-summary"><UsersRound size={15} /><span>{reachableMembers.length} eligible members</span><span className="channel-counts">{selectedChannels.map((channel) => `${channel === 'whatsapp' ? 'WhatsApp' : channel === 'sms' ? 'SMS' : 'Email'} ${channelRecipientCounts[channel]}`).join(' · ') || 'Choose a channel'}</span></div>
                <button className="primary-button queue-message-button" onClick={queueBroadcast}><Send size={15} />{scheduledAt ? 'Schedule broadcast' : 'Queue broadcast'}</button>
              </article>
              <div className="message-side-column">
                <article className="panel message-preview-panel"><div className="panel-heading"><div><div className="section-kicker">PREVIEW</div><h2>Channel previews</h2></div></div>
                  {selectedChannels.includes('whatsapp') && <div className="channel-preview"><div className="channel-preview-title"><span className="channel-option-icon whatsapp"><MessageCircle size={15} /></span><strong>WhatsApp</strong></div><div className="whatsapp-preview"><div className="whatsapp-preview-name">Church of Christ, Lashibi</div><strong>{messageTitle || 'Message title'}</strong><p>{messageBody || 'Your weekly message will appear here.'}</p><small>Preview only · no message sent</small></div></div>}
                  {selectedChannels.includes('sms') && <div className="channel-preview"><div className="channel-preview-title"><span className="channel-option-icon sms"><MessageSquareText size={15} /></span><strong>SMS</strong></div><div className="sms-preview"><strong>{messageTitle || 'Message title'}</strong><p>{messageBody || 'Your announcement will appear here.'}</p><small>{smsPreview.length} characters · recipients consented to SMS</small></div></div>}
                  {selectedChannels.includes('email') && <div className="channel-preview"><div className="channel-preview-title"><span className="channel-option-icon email"><Send size={15} /></span><strong>Email</strong></div><div className="sms-preview"><strong>{messageTitle || 'Message title'}</strong><p>{messageBody || 'Your announcement will appear here.'}</p><small>Plain-text email · recipients consented to email</small></div></div>}
                  {selectedChannels.length === 0 && <div className="empty-state">Choose WhatsApp or SMS to preview the message.</div>}
                  <div className="no-fallback-note"><ShieldCheck size={14} /> No cross-channel fallback. Each member receives only channels they opted into.</div>
                </article>
                <article className="panel broadcast-panel"><div className="panel-heading"><div><div className="section-kicker">PERSISTED QUEUE</div><h2>Recent broadcasts</h2></div><span className="results-count">{broadcastHistory.length}</span></div>{broadcastHistory.length > 0 ? broadcastHistory.map((broadcast) => <div className="broadcast-row" key={broadcast.id}><span className="broadcast-icon"><MessageSquareText size={17} /></span><div className="broadcast-copy"><strong>{broadcast.title}</strong><span>{broadcast.audience} · {broadcast.channels.map((channel) => channel === 'whatsapp' ? 'WhatsApp' : channel === 'sms' ? 'SMS' : 'Email').join(' + ')} · {broadcast.recipients} recipients{broadcast.deliveryCounts ? ` · ${broadcast.deliveryCounts.sent ?? 0} sent, ${broadcast.deliveryCounts.failed ?? 0} failed` : ''}</span></div><span className={`broadcast-status ${broadcast.status.toLowerCase()}`}>{broadcast.status}</span><time>{broadcast.scheduledFor || broadcast.createdAt}</time>{!isDemoSession && ['Queued', 'Scheduled'].includes(broadcast.status) && <button className="text-action" onClick={() => void cancelBroadcast(broadcast)}>Cancel</button>}{!isDemoSession && (broadcast.deliveryCounts?.failed ?? 0) > 0 && <button className="text-action" onClick={() => void retryBroadcast(broadcast)}>Retry failed</button>}</div>) : <div className="broadcast-empty">Queued and scheduled messages appear here with provider delivery status.</div>}</article>
              </div>
            </div>
            <div className="privacy-banner"><ShieldCheck size={19} /><div><strong>Respect member preferences</strong><span>Store consent by channel, honour opt-outs, and keep pastoral conversations out of bulk broadcasts.</span></div></div>
          </section>}

          {section === 'Mid-week' && (
            <section className="section-view midweek-view">
              <div className="section-view-heading">
                <div>
                  <div className="eyebrow"><span className="live-dot" />WEDNESDAY & FRIDAY EVENINGS</div>
                  <h1>Mid-week attendance</h1>
                  <p>Track each gathering separately and compare attendance over time.</p>
                </div>
              </div>

              <form className="panel attendance-entry-panel" onSubmit={recordServiceAttendance}>
                <div className="panel-heading">
                  <div><div className="section-kicker">RECORD A GATHERING</div><h2>Service attendance</h2></div>
                  <span className="checked-in-tag"><span /> Count only</span>
                </div>
                <div className="attendance-form-grid">
                  <label>Service
                    <select value={selectedService} onChange={(event) => changeAttendanceService(event.target.value as ServiceId)}>
                      {serviceSchedules.map((service) => <option key={service.id} value={service.id}>{service.name} · {service.time}</option>)}
                    </select>
                  </label>
                  <label>Service date
                    <input type="date" value={serviceDate} onChange={(event) => changeAttendanceDate(event.target.value)} required />
                  </label>
                  <label>Total people present<output className="attendance-total">{attendanceCount}</output></label>
                  <button className="primary-button attendance-submit" type="submit"><Check size={16} /> Save attendance</button>
                </div>
                <div className="attendance-breakdowns">
                  <AttendanceBreakdownFields title="In-person" value={displayedInPersonAttendance} onChange={(field, value) => { setAttendanceBreakdownEdited(true); setInPersonAttendance((current) => ({ ...current, [field]: value })); }} />
                  <AttendanceBreakdownFields title="Zoom" value={displayedZoomAttendance} onChange={(field, value) => { setAttendanceBreakdownEdited(true); setZoomAttendance((current) => ({ ...current, [field]: value })); }} />
                </div>
                <p className="attendance-form-note"><ShieldCheck size={14} /> Visitors are a subset of the group counts. Re-entering a service/date updates that meeting.</p>
              </form>

              <div className="metric-grid compact-grid">
                <MetricCard label="Latest meeting" value={String(latestServiceRecord?.count ?? 0)} note="people present" change={`${trendChange >= 0 ? '+' : ''}${trendChange}%`} icon={UsersRound} tone="metric-sage" direction={trendChange >= 0 ? 'up' : 'down'} />
                <MetricCard label="Overall average" value={String(serviceAverage)} note="per recorded meeting" change={`${selectedServiceRecords.length} logged`} icon={Activity} tone="metric-blue" />
                <MetricCard label="Meetings recorded" value={String(selectedServiceRecords.length)} note={selectedServiceDetails.name} change="dated records" icon={CalendarCheck2} tone="metric-terracotta" />
                <MetricCard label="Recent trend" value={`${trendRecords.length} meetings`} note="shown for this service" change="8-week view" icon={ArrowUpRight} tone="metric-gold" />
              </div>

              <div className="midweek-results">
                <article className="panel midweek-trend-panel">
                  <div className="panel-heading">
                    <div><div className="section-kicker">LAST EIGHT MEETINGS</div><h2>{selectedServiceDetails.name} trend</h2></div>
                    <span className="trend-service-time"><Clock3 size={14} /> {selectedServiceDetails.weekday} · {selectedServiceDetails.time}</span>
                  </div>
                  {trendRecords.length > 0 ? (
                    <div className="midweek-chart" role="img" aria-label={`${selectedServiceDetails.name} attendance trend for the most recent ${trendRecords.length} meetings`}>
                      <div className="midweek-axis">{trendGuides.map((guide, index) => <span key={`${guide}-${index}`}>{guide}</span>)}</div>
                      <div className="midweek-bars">
                        {trendRecords.map((record) => <div className="midweek-column" key={`${record.serviceId}-${record.date}`}>
                          <strong>{record.count}</strong>
                          <div className={`midweek-bar ${record === latestServiceRecord ? 'current' : ''}`} style={{ height: `${Math.max(6, (record.count / trendMaximum) * 100)}%` }} />
                          <span>{new Date(`${record.date}T12:00:00`).toLocaleDateString('en-GH', { day: 'numeric', month: 'short' })}</span>
                        </div>)}
                      </div>
                    </div>
                  ) : <div className="empty-state">No meetings recorded yet for this service.</div>}
                  <div className="attendance-foot"><span><i className="legend-dot" /> People present</span><span>Each bar is one meeting, not a weekly total.</span></div>
                </article>

                <article className="panel midweek-history-panel">
                  <div className="panel-heading"><div><div className="section-kicker">SERVICE LOG</div><h2>Recent meetings</h2></div><span className="results-count">{selectedServiceRecords.length} total</span></div>
                  <div className="midweek-history-list">
                    {latestHistory.length > 0 ? latestHistory.map((record) => <div className="midweek-history-row" key={`${record.serviceId}-${record.date}`}>
                      <span className="history-calendar"><CalendarDays size={16} /></span>
                      <span className="history-date"><strong>{new Date(`${record.date}T12:00:00`).toLocaleDateString('en-GH', { weekday: 'short', day: 'numeric', month: 'short' })}</strong><small>{selectedServiceDetails.name}</small>{record.inPerson && record.zoom && <small>In-person {countedPeople(record.inPerson)} · Zoom {countedPeople(record.zoom)}</small>}</span>
                      <strong className="history-count">{record.count}<small>present</small></strong>
                    </div>) : <div className="empty-state">Save the first attendance count to start this trend.</div>}
                  </div>
                  <div className="local-data-note"><span className="offline-dot" /> {isDemoSession ? 'Demo records are held by the local trial server.' : 'Attendance is stored in the church database.'}</div>
                </article>
              </div>
            </section>
          )}

          <footer className="page-footer"><span>GraceFlow · Church of Christ, Lashibi</span><span>Serving one congregation, together.</span></footer>
        </div>
      </main>

      {notice && <div className="toast" role="status"><span><Check size={15} /></span>{notice}<button onClick={() => setNotice('')} aria-label="Dismiss notification"><X size={15} /></button></div>}

      {modal && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null); }}>
        <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div className="modal-heading"><span className="modal-icon">{modal === 'member' ? <UsersRound size={20} /> : modal === 'giving' ? <HandCoins size={20} /> : <MessageSquareText size={20} />}</span><button className="icon-button" onClick={() => setModal(null)} aria-label="Close dialog"><X size={19} /></button></div>
          <div className="section-kicker">{modal === 'member' ? 'WELCOME SOMEONE IN' : modal === 'giving' ? 'STEWARDSHIP' : 'COMMUNITY CARE'}</div>
          <h2 id="modal-title">{modal === 'member' ? editingMember ? 'Edit member' : 'Add a person' : modal === 'giving' ? 'Record a contribution' : 'Compose a message'}</h2>
          <p className="modal-description">{modal === 'member' ? editingMember ? 'Update this member’s directory details.' : 'Start a profile for someone in your congregation.' : modal === 'giving' ? 'Log an offering or special gift for reconciliation.' : 'Prepare a note for the people in your care.'}</p>
          <form onSubmit={submitForm} className="modal-form">
            {modal === 'member' ? <>
              <label>Full name<input name="name" placeholder="e.g. Nana Yeboah" defaultValue={editingMember?.name} required autoFocus /></label>
              <label>Ministry group<input name="group" placeholder="e.g. Youth Ministry" defaultValue={editingMember?.group} /></label>
              <label>Role<input name="role" placeholder="Member" defaultValue={editingMember?.role} /></label>
              <label>Household<select name="householdId" defaultValue={editingMember?.householdId ?? ''}><option value="">Not assigned</option>{households.map((household) => <option key={household.id} value={household.id}>{household.name}</option>)}</select></label>
              <label>Connection<select name="connection" defaultValue={memberStatusCode(editingMember?.status ?? 'new_here')}><option value="new_here">New here</option><option value="active">Active member</option><option value="needs_visit">Needs a visit</option><option value="inactive">Inactive</option></select></label>
              <label>Phone<input name="phone" type="tel" maxLength={32} defaultValue={editingMember?.phone} /></label>
              <label>Email<input name="email" type="email" maxLength={254} defaultValue={editingMember?.email} /></label>
            </> : modal === 'giving' ? <>
              <label>Amount (GH₵)<input type="number" name="amount" min="1" step="0.01" placeholder="0.00" required autoFocus /></label>
              <label>Fund<select name="fund"><option>Lord&apos;s Day Offering</option><option>Benevolence Fund</option><option>Evangelism & Mission</option><option>Building Donations</option></select></label>
              <label>Method<select name="method"><option>Cash count</option><option>Mobile Money</option><option>Bank transfer</option><option>Card</option></select></label>
            </> : <>
              <label>Recipients<select name="recipients"><option>All members</option><option>Youth Ministry</option><option>Women of Faith</option><option>Care & Support</option></select></label>
              <label>Channel<select name="channel"><option>WhatsApp</option><option>Email</option><option>SMS</option></select></label>
              <label>Message<textarea name="message" placeholder="Write a thoughtful note..." required rows={3} /></label>
            </>}
            <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setModal(null)}>Cancel</button><button type="submit" className="primary-button">{modal === 'member' ? editingMember ? <><Check size={16} /> Save changes</> : <><Plus size={16} /> Add person</> : modal === 'giving' ? <><Check size={16} /> Record gift</> : <><Send size={15} /> Save message</>}</button></div>
          </form>
        </section>
      </div>}
      </div>
  );
}
