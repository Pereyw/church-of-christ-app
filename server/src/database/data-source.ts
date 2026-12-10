import 'dotenv/config';
import { DataSource } from 'typeorm';
import { Broadcast } from './entities/broadcast.entity';
import { BroadcastRecipient } from './entities/broadcast-recipient.entity';
import { AccountToken } from './entities/account-token.entity';
import { AuditLog } from './entities/audit-log.entity';
import { AttendanceCheckIn } from './entities/attendance-check-in.entity';
import { AttendanceServiceRecord } from './entities/attendance-service.entity';
import { Household } from './entities/household.entity';
import { Member } from './entities/member.entity';
import { MemberGuardian } from './entities/member-guardian.entity';
import { MemberChannelConsent } from './entities/member-channel-consent.entity';
import { RefreshSession } from './entities/refresh-session.entity';
import { User } from './entities/user.entity';
import { ExpenseRequest } from './entities/expense-request.entity';
import { ExpenseApproval } from './entities/expense-approval.entity';
import { AttendanceRecord } from './entities/attendance-record.entity';
import { GivingRecord } from './entities/giving-record.entity';
import { FinancialReportDetail } from './entities/financial-report-detail.entity';
import { InitialChurchCommunicationSchema1761600000000 } from './migrations/1761600000000-InitialChurchCommunicationSchema';
import { AuthSessionsAndAudit1761700000000 } from './migrations/1761700000000-AuthSessionsAndAudit';
import { FinanceApprovalsAndLeaders1761800000000 } from './migrations/1761800000000-FinanceApprovalsAndLeaders';
import { OperationalRecords1761900000000 } from './migrations/1761900000000-OperationalRecords';
import { AttendanceBreakdowns1762000000000 } from './migrations/1762000000000-AttendanceBreakdowns';
import { DeliveryAccountsAndCheckIn1762100000000 } from './migrations/1762100000000-DeliveryAccountsAndCheckIn';
import { InventoryAudit } from './entities/inventory-audit.entity';
import { InventoryDisposalRequest } from './entities/inventory-disposal-request.entity';
import { InventoryItem } from './entities/inventory-item.entity';
import { ChurchInventory1762200000000 } from './migrations/1762200000000-ChurchInventory';

const dataSource = new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_SSL === 'true'
    ? { rejectUnauthorized: true }
    : false,
  entities: [Household, Member, MemberChannelConsent, Broadcast, BroadcastRecipient, User, RefreshSession, AuditLog, ExpenseRequest, ExpenseApproval, AttendanceRecord, GivingRecord, FinancialReportDetail, AccountToken, AttendanceServiceRecord, AttendanceCheckIn, MemberGuardian, InventoryItem, InventoryAudit, InventoryDisposalRequest],
  migrations: [
    InitialChurchCommunicationSchema1761600000000,
    AuthSessionsAndAudit1761700000000,
    FinanceApprovalsAndLeaders1761800000000,
    OperationalRecords1761900000000,
    AttendanceBreakdowns1762000000000,
    DeliveryAccountsAndCheckIn1762100000000,
    ChurchInventory1762200000000,
  ],
  synchronize: false,
  migrationsRun: false,
});

export default dataSource;