import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { AttendanceRecord } from '../database/entities/attendance-record.entity';
import { AttendanceCheckIn } from '../database/entities/attendance-check-in.entity';
import { AttendanceServiceRecord } from '../database/entities/attendance-service.entity';
import { MemberGuardian } from '../database/entities/member-guardian.entity';
import { Member } from '../database/entities/member.entity';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';

@Module({
  imports: [TypeOrmModule.forFeature([AttendanceRecord, AttendanceCheckIn, AttendanceServiceRecord, MemberGuardian, Member]), AuthModule, AuditModule],
  controllers: [AttendanceController],
  providers: [AttendanceService],
})
export class AttendanceModule {}
