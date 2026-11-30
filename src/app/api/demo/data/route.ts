import { createDemoState, demoModeEnabled, type DemoAction, type DemoMember, type DemoState } from '../../../../lib/demo-state';

const globalForDemo = globalThis as typeof globalThis & { graceflowDemoState?: DemoState };
const SESSION_COOKIE = 'graceflow_demo_session=active';

function isDemoEnabled() {
  return demoModeEnabled && process.env.NODE_ENV !== 'production';
}

function isSignedIn(request: Request) {
  return request.headers.get('cookie')?.split(';').some((cookie) => cookie.trim() === SESSION_COOKIE) ?? false;
}

function isBroadcast(value: unknown): value is Extract<DemoAction, { type: 'queue-broadcast' }>['broadcast'] {
  if (!value || typeof value !== 'object') return false;
  const broadcast = value as Partial<Extract<DemoAction, { type: 'queue-broadcast' }>['broadcast']>;
  return typeof broadcast.title === 'string'
    && broadcast.title.trim().length > 0
    && Array.isArray(broadcast.channels)
    && broadcast.channels.length > 0
    && broadcast.channels.every((channel) => ['whatsapp', 'sms', 'email'].includes(channel))
    && Number.isInteger(broadcast.recipients)
    && (broadcast.recipients ?? 0) >= 1;
}

function getState() {
  globalForDemo.graceflowDemoState ??= createDemoState();
  globalForDemo.graceflowDemoState.expenses ??= [];
  globalForDemo.graceflowDemoState.financialReportDetails ??= [];
  return globalForDemo.graceflowDemoState;
}

function isMember(value: unknown): value is DemoMember {
  if (!value || typeof value !== 'object') return false;
  const member = value as Partial<DemoMember>;
  return typeof member.name === 'string'
    && member.name.trim().length > 0
    && member.name.length <= 200
    && typeof member.role === 'string'
    && typeof member.group === 'string'
    && typeof member.status === 'string'
    && typeof member.initials === 'string'
    && typeof member.color === 'string'
    && Array.isArray(member.consentedChannels)
    && member.consentedChannels.every((channel) => ['whatsapp', 'sms', 'email'].includes(channel));
}

function badRequest(message: string) {
  return Response.json({ message }, { status: 400 });
}

export async function GET(request: Request) {
  if (!isDemoEnabled()) return Response.json({ message: 'Not found' }, { status: 404 });
  if (!isSignedIn(request)) return Response.json({ message: 'Not signed in' }, { status: 401 });
  return Response.json(getState());
}

export async function POST(request: Request) {
  if (!isDemoEnabled()) return Response.json({ message: 'Not found' }, { status: 404 });
  if (!isSignedIn(request)) return Response.json({ message: 'Not signed in' }, { status: 401 });

  let action: DemoAction;
  try {
    action = await request.json() as DemoAction;
  } catch {
    return badRequest('Request body must be valid JSON');
  }

  const state = getState();
  switch (action?.type) {
    case 'add-member':
      if (!isMember(action.member)) return badRequest('A valid member is required');
      if (state.members.some((member) => member.name.toLocaleLowerCase() === action.member.name.trim().toLocaleLowerCase())) {
        return badRequest('A member with that name already exists');
      }
      state.members = [{ ...action.member, name: action.member.name.trim() }, ...state.members];
      break;
    case 'update-member': {
      if (typeof action.name !== 'string' || !isMember(action.member)) return badRequest('A valid member update is required');
      const index = state.members.findIndex((member) => member.name.toLocaleLowerCase() === action.name.trim().toLocaleLowerCase());
      if (index < 0) return badRequest('Member not found');
      const duplicate = state.members.some((member, memberIndex) => memberIndex !== index
        && member.name.toLocaleLowerCase() === action.member.name.trim().toLocaleLowerCase());
      if (duplicate) return badRequest('A member with that name already exists');
      state.members[index] = { ...action.member, name: action.member.name.trim() };
      break;
    }
    case 'import-members':
      if (!Array.isArray(action.members) || action.members.length === 0 || action.members.length > 500 || !action.members.every(isMember)) {
        return badRequest('Provide between 1 and 500 valid members');
      }
      {
        const existingNames = new Set(state.members.map((member) => member.name.toLocaleLowerCase()));
        const incomingNames = new Set<string>();
        if (action.members.some((member) => {
          const name = member.name.trim().toLocaleLowerCase();
          if (existingNames.has(name) || incomingNames.has(name)) return true;
          incomingNames.add(name);
          return false;
        })) return badRequest('Imported member names must be unique');
      }
      state.members = [...action.members.map((member) => ({ ...member, name: member.name.trim() })), ...state.members];
      break;
    case 'record-attendance':
      if (!action.record || !['wednesday', 'friday', 'sunday'].includes(action.record.serviceId)
        || !/^\d{4}-\d{2}-\d{2}$/.test(action.record.date)
        || Number.isNaN(new Date(`${action.record.date}T12:00:00`).getTime())
        || new Date(`${action.record.date}T12:00:00`).toISOString().slice(0, 10) !== action.record.date
        || !Number.isInteger(action.record.count) || action.record.count < 0 || action.record.count > 10000) {
        return badRequest('Attendance requires a valid service, date, and non-negative whole-number count');
      }
      if (action.record.inPerson || action.record.zoom) {
        const inPerson = action.record.inPerson;
        const zoom = action.record.zoom;
        const isValidBreakdown = (group: typeof inPerson) => group !== undefined
          && ['men', 'women', 'children', 'visitors'].every((key) => {
            const value = group[key as keyof typeof group];
            return Number.isInteger(value) && value >= 0 && value <= 10000;
          })
          && group.visitors <= group.men + group.women + group.children;
        if (!inPerson || !zoom || !isValidBreakdown(inPerson) || !isValidBreakdown(zoom)
          || action.record.count !== inPerson.men + inPerson.women + inPerson.children
            + zoom.men + zoom.women + zoom.children
          || action.record.count > 10000) {
          return badRequest('Attendance breakdowns require valid counts, with visitors included in the group totals');
        }
      }
      state.attendanceRecords = [
        ...state.attendanceRecords.filter((record) => record.serviceId !== action.record.serviceId || record.date !== action.record.date),
        action.record,
      ].sort((left, right) => left.date.localeCompare(right.date));
      if (action.record.serviceId === 'sunday') {
        state.attendees = state.attendanceRecords.filter((record) => record.serviceId === 'sunday').slice(-1)[0]?.count ?? 0;
      }
      break;
    case 'record-giving':
      if (!action.adjustment || !Number.isFinite(action.adjustment.amount) || action.adjustment.amount <= 0
        || action.adjustment.amount > 1_000_000_000 || typeof action.adjustment.fund !== 'string'
        || !/^\d{4}-\d{2}-\d{2}$/.test(action.adjustment.date)
        || Number.isNaN(new Date(`${action.adjustment.date}T12:00:00`).getTime())
        || new Date(`${action.adjustment.date}T12:00:00`).toISOString().slice(0, 10) !== action.adjustment.date
        || (action.adjustment.method !== undefined && typeof action.adjustment.method !== 'string')
        || (action.adjustment.reference !== undefined && (typeof action.adjustment.reference !== 'string' || action.adjustment.reference.length > 100))
        || (action.adjustment.receivedBy !== undefined && (typeof action.adjustment.receivedBy !== 'string' || action.adjustment.receivedBy.length > 200))) {
        return badRequest('A valid positive contribution amount, fund, and date are required');
      }
      state.givingTotal += action.adjustment.amount;
      state.givingAdjustments = [...state.givingAdjustments, {
        ...action.adjustment,
        fund: action.adjustment.fund.trim(),
        method: action.adjustment.method?.trim(),
        reference: action.adjustment.reference?.trim(),
        receivedBy: action.adjustment.receivedBy?.trim(),
      }];
      break;
    case 'record-expense':
      if (!action.expense || typeof action.expense.category !== 'string' || !action.expense.category.trim()
        || typeof action.expense.description !== 'string' || !action.expense.description.trim()
        || typeof action.expense.payee !== 'string' || !action.expense.payee.trim()
        || !Number.isFinite(action.expense.amount) || action.expense.amount <= 0 || action.expense.amount > 1_000_000_000
        || !/^\d{4}-\d{2}-\d{2}$/.test(action.expense.date)
        || Number.isNaN(new Date(`${action.expense.date}T12:00:00`).getTime())
        || new Date(`${action.expense.date}T12:00:00`).toISOString().slice(0, 10) !== action.expense.date
        || typeof action.expense.paymentMethod !== 'string' || !action.expense.paymentMethod.trim()
        || typeof action.expense.reference !== 'string' || action.expense.reference.length > 100
        || typeof action.expense.approvedBy !== 'string' || action.expense.approvedBy.length > 200) {
        return badRequest('A valid expense category, description, payee, amount, date, and payment method are required');
      }
      state.expenses = [...state.expenses, {
        ...action.expense,
        category: action.expense.category.trim(),
        description: action.expense.description.trim(),
        payee: action.expense.payee.trim(),
        paymentMethod: action.expense.paymentMethod.trim(),
        reference: action.expense.reference.trim(),
        approvedBy: action.expense.approvedBy.trim(),
      }];
      break;
    case 'save-financial-report-details':
      if (!action.details || typeof action.details.periodKey !== 'string'
        || !/^\d{4}-(\d{2}|Q[1-4]|YEAR)$/.test(action.details.periodKey)
        || ![action.details.openingBalance, action.details.closingCash, action.details.closingBank]
          .every((amount) => Number.isFinite(amount) && amount >= 0 && amount <= 1_000_000_000)
        || typeof action.details.reviewedBy !== 'string' || action.details.reviewedBy.length > 200
        || typeof action.details.notes !== 'string' || action.details.notes.length > 2000) {
        return badRequest('Provide valid report period balances, reviewer, and notes');
      }
      state.financialReportDetails = [
        ...state.financialReportDetails.filter((details) => details.periodKey !== action.details.periodKey),
        {
          ...action.details,
          reviewedBy: action.details.reviewedBy.trim(),
          notes: action.details.notes.trim(),
        },
      ];
      break;
    case 'queue-broadcast':
      if (!isBroadcast(action.broadcast)) {
        return badRequest('A valid broadcast with at least one opted-in recipient is required');
      }
      state.broadcastHistory = [action.broadcast, ...state.broadcastHistory];
      break;
    case 'check-in':
      state.attendees += 1;
      break;
    default:
      return badRequest('Unsupported demo action');
  }

  return Response.json(state);
}

export async function DELETE(request: Request) {
  if (!isDemoEnabled()) return Response.json({ message: 'Not found' }, { status: 404 });
  if (!isSignedIn(request)) return Response.json({ message: 'Not signed in' }, { status: 401 });
  globalForDemo.graceflowDemoState = createDemoState();
  return Response.json(globalForDemo.graceflowDemoState);
}
