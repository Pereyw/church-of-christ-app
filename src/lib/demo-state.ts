import type { InventoryAudit, InventoryDisposalRequest, InventoryItem } from './inventory-types';

export type DemoChannel = 'whatsapp' | 'sms' | 'email';

export type DemoMember = {
  name: string;
  role: string;
  group: string;
  status: string;
  initials: string;
  color: string;
  household?: string;
  phone?: string;
  email?: string;
  consentedChannels: DemoChannel[];
};

export type DemoAttendanceRecord = {
  serviceId: 'wednesday' | 'friday' | 'sunday';
  date: string;
  count: number;
  inPerson?: {
    men: number;
    women: number;
    children: number;
    visitors: number;
  };
  zoom?: {
    men: number;
    women: number;
    children: number;
    visitors: number;
  };
};

export type DemoGivingAdjustment = {
  fund: string;
  amount: number;
  date: string;
  method?: string;
  reference?: string;
  receivedBy?: string;
};

export type DemoExpenseRecord = {
  category: string;
  description: string;
  payee: string;
  amount: number;
  date: string;
  paymentMethod: string;
  reference: string;
  approvedBy: string;
};

export type DemoFinancialReportDetails = {
  periodKey: string;
  openingBalance: number;
  closingCash: number;
  closingBank: number;
  reviewedBy: string;
  notes: string;
};

export type DemoBroadcastRecord = {
  id: string;
  title: string;
  audience: string;
  channels: DemoChannel[];
  recipients: number;
  recipientsByChannel: Partial<Record<DemoChannel, number>>;
  status: 'Queued' | 'Scheduled';
  scheduledFor?: string;
  createdAt: string;
};

export type DemoState = {
  members: DemoMember[];
  attendees: number;
  attendanceRecords: DemoAttendanceRecord[];
  givingTotal: number;
  givingAdjustments: DemoGivingAdjustment[];
  expenses: DemoExpenseRecord[];
  inventoryItems: InventoryItem[];
  inventoryAudits: InventoryAudit[];
  inventoryDisposalRequests: InventoryDisposalRequest[];
  financialReportDetails: DemoFinancialReportDetails[];
  broadcastHistory: DemoBroadcastRecord[];
};

export type DemoAction =
  | { type: 'add-member'; member: DemoMember }
  | { type: 'update-member'; name: string; member: DemoMember }
  | { type: 'import-members'; members: DemoMember[] }
  | { type: 'record-attendance'; record: DemoAttendanceRecord }
  | { type: 'record-giving'; adjustment: DemoGivingAdjustment }
  | { type: 'record-expense'; expense: DemoExpenseRecord }
  | { type: 'add-inventory-item'; item: InventoryItem }
  | { type: 'update-inventory-item'; item: InventoryItem }
  | { type: 'create-inventory-audit'; audit: InventoryAudit }
  | { type: 'complete-inventory-audit'; audit: InventoryAudit }
  | { type: 'request-inventory-disposal'; request: InventoryDisposalRequest }
  | { type: 'save-financial-report-details'; details: DemoFinancialReportDetails }
  | { type: 'queue-broadcast'; broadcast: DemoBroadcastRecord }
  | { type: 'check-in' };

export function createDemoState(): DemoState {
  return {
    members: [],
    attendees: 0,
    attendanceRecords: [],
    givingTotal: 0,
    givingAdjustments: [],
    expenses: [],
    inventoryItems: [],
    inventoryAudits: [],
    inventoryDisposalRequests: [],
    financialReportDetails: [],
    broadcastHistory: [],
  };
}

export const demoModeEnabled = process.env.NODE_ENV !== 'production'
  && process.env.NEXT_PUBLIC_GRACEFLOW_DEMO_MODE === 'true';
