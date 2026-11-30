import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { ExpenseApproval } from '../database/entities/expense-approval.entity';
import { ExpenseRequest } from '../database/entities/expense-request.entity';
import { GivingRecord } from '../database/entities/giving-record.entity';
import { FinancialReportDetail } from '../database/entities/financial-report-detail.entity';
import { User } from '../database/entities/user.entity';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';

@Module({
  imports: [TypeOrmModule.forFeature([User, ExpenseRequest, ExpenseApproval, GivingRecord, FinancialReportDetail]), AuthModule, AuditModule],
  controllers: [FinanceController],
  providers: [FinanceService],
})
export class FinanceModule {}
