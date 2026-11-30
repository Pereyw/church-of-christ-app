import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateExpenseRequestDto } from './dto/create-expense-request.dto';
import { CreateLeaderUserDto } from './dto/create-leader-user.dto';
import { DecideExpenseDto } from './dto/decide-expense.dto';
import { RecordExpensePaymentDto } from './dto/record-expense-payment.dto';
import { UpdateLeaderActiveDto } from './dto/update-leader-active.dto';
import { RecordGivingDto } from './dto/record-giving.dto';
import { SaveReportDetailsDto } from './dto/save-report-details.dto';
import { FinanceService } from './finance.service';

const STAFF_ROLES = ['administrator', 'elder', 'deacon', 'ministry_leader'] as const;

@Controller('finance')
@UseGuards(AccessTokenGuard, RolesGuard)
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get('leaders')
  @Roles('administrator')
  listLeaders() {
    return this.finance.listLeaders();
  }

  @Post('leaders')
  @Roles('administrator')
  createLeader(@Body() dto: CreateLeaderUserDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.finance.createLeader(dto, actor);
  }

  @Patch('leaders/:id/active')
  @Roles('administrator')
  updateLeaderActive(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLeaderActiveDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.finance.updateLeaderActive(id, dto, actor);
  }

  @Get('expense-requests')
  @Roles(...STAFF_ROLES)
  listExpenseRequests(@CurrentUser() actor: AuthenticatedUser) {
    return this.finance.listExpenseRequests(actor);
  }

  @Get('giving')
  @Roles(...STAFF_ROLES)
  listGiving() {
    return this.finance.listGiving();
  }

  @Post('giving')
  @Roles('administrator', 'elder', 'deacon')
  recordGiving(@Body() dto: RecordGivingDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.finance.recordGiving(dto, actor);
  }

  @Get('report-details')
  @Roles(...STAFF_ROLES)
  listReportDetails() {
    return this.finance.listReportDetails();
  }

  @Post('report-details')
  @Roles('administrator', 'elder', 'deacon')
  saveReportDetails(@Body() dto: SaveReportDetailsDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.finance.saveReportDetails(dto, actor);
  }

  @Post('expense-requests')
  @Roles(...STAFF_ROLES)
  createExpenseRequest(@Body() dto: CreateExpenseRequestDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.finance.createExpenseRequest(dto, actor);
  }

  @Patch('expense-requests/:id/decision')
  @Roles('elder', 'deacon', 'ministry_leader')
  decideExpense(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideExpenseDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.finance.decideExpense(id, dto, actor);
  }

  @Patch('expense-requests/:id/payment')
  @Roles('administrator', 'elder', 'deacon')
  recordPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordExpensePaymentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.finance.recordPayment(id, dto, actor);
  }
}
