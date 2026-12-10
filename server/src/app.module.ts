import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { Broadcast } from './database/entities/broadcast.entity';
import { BroadcastRecipient } from './database/entities/broadcast-recipient.entity';
import { AccountToken } from './database/entities/account-token.entity';
import { AuditLog } from './database/entities/audit-log.entity';
import { AttendanceCheckIn } from './database/entities/attendance-check-in.entity';
import { AttendanceServiceRecord } from './database/entities/attendance-service.entity';
import { Household } from './database/entities/household.entity';
import { Member } from './database/entities/member.entity';
import { MemberGuardian } from './database/entities/member-guardian.entity';
import { MemberChannelConsent } from './database/entities/member-channel-consent.entity';
import { RefreshSession } from './database/entities/refresh-session.entity';
import { User } from './database/entities/user.entity';
import { ExpenseRequest } from './database/entities/expense-request.entity';
import { ExpenseApproval } from './database/entities/expense-approval.entity';
import { HealthModule } from './health/health.module';
import { MembersModule } from './members/members.module';
import { SecurityModule } from './security/security.module';
import { FinanceModule } from './finance/finance.module';
import { AttendanceRecord } from './database/entities/attendance-record.entity';
import { GivingRecord } from './database/entities/giving-record.entity';
import { FinancialReportDetail } from './database/entities/financial-report-detail.entity';
import { AttendanceModule } from './attendance/attendance.module';
import { CommunicationsModule } from './communications/communications.module';
import { InventoryModule } from './inventory/inventory.module';
import { InventoryAudit } from './database/entities/inventory-audit.entity';
import { InventoryDisposalRequest } from './database/entities/inventory-disposal-request.entity';
import { InventoryItem } from './database/entities/inventory-item.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        url: config.getOrThrow<string>('DATABASE_URL'),
        ssl: config.get('DATABASE_SSL') === 'true' ? { rejectUnauthorized: true } : false,
        entities: [Household, Member, MemberChannelConsent, Broadcast, BroadcastRecipient, User, RefreshSession, AuditLog, ExpenseRequest, ExpenseApproval, AttendanceRecord, GivingRecord, FinancialReportDetail, AccountToken, AttendanceServiceRecord, AttendanceCheckIn, MemberGuardian, InventoryItem, InventoryAudit, InventoryDisposalRequest],
        synchronize: false,
        migrationsRun: false,
        retryAttempts: 5,
        retryDelay: 2000,
        extra: { max: 10, application_name: 'graceflow-api' },
      }),
    }),
    AuthModule,
    SecurityModule,
    MembersModule,
    FinanceModule,
    AttendanceModule,
    CommunicationsModule,
    InventoryModule,
    HealthModule,
  ],
})
export class AppModule {}