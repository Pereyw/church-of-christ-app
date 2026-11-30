import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { RecordAttendanceDto } from './dto/record-attendance.dto';
import { CheckInDto } from './dto/check-in.dto';
import { CheckOutDto } from './dto/check-out.dto';
import { SetGuardianDto } from './dto/set-guardian.dto';
import { AttendanceService } from './attendance.service';

const STAFF_ROLES = ['administrator', 'elder', 'deacon', 'ministry_leader'] as const;

@Controller('attendance')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(...STAFF_ROLES)
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get()
  list() {
    return this.attendance.list();
  }

  @Post()
  record(@Body() dto: RecordAttendanceDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.attendance.record(dto, actor);
  }

  @Get('check-ins')
  checkIns(@Query('serviceId') serviceId: string, @Query('date') date: string) {
    return this.attendance.listCheckIns(serviceId, date);
  }

  @Post('check-ins')
  checkIn(@Body() dto: CheckInDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.attendance.checkIn(dto, actor);
  }

  @Patch('check-ins/:id/check-out')
  checkOut(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CheckOutDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attendance.checkOut(id, dto, actor);
  }

  @Post('members/:memberId/guardians')
  @Roles('administrator')
  addGuardian(
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: SetGuardianDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attendance.addGuardian(memberId, dto.guardianMemberId, actor);
  }

  @Delete('members/:memberId/guardians/:guardianMemberId')
  @Roles('administrator')
  removeGuardian(
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Param('guardianMemberId', ParseUUIDPipe) guardianMemberId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.attendance.removeGuardian(memberId, guardianMemberId, actor);
  }
}
