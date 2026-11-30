import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AccountService } from '../auth/account.service';
import { ExpenseApproval } from '../database/entities/expense-approval.entity';
import { ExpenseRequest } from '../database/entities/expense-request.entity';
import { GivingRecord } from '../database/entities/giving-record.entity';
import { FinancialReportDetail } from '../database/entities/financial-report-detail.entity';
import { User } from '../database/entities/user.entity';
import { AuthenticatedUser } from '../auth/auth.types';
import { CreateExpenseRequestDto } from './dto/create-expense-request.dto';
import { CreateLeaderUserDto } from './dto/create-leader-user.dto';
import { DecideExpenseDto } from './dto/decide-expense.dto';
import { RecordExpensePaymentDto } from './dto/record-expense-payment.dto';
import { UpdateLeaderActiveDto } from './dto/update-leader-active.dto';
import { RecordGivingDto } from './dto/record-giving.dto';
import { SaveReportDetailsDto } from './dto/save-report-details.dto';

const LEADER_ROLES = ['elder', 'deacon', 'ministry_leader'] as const;

@Injectable()
export class FinanceService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(ExpenseRequest) private readonly requests: Repository<ExpenseRequest>,
    @InjectRepository(ExpenseApproval) private readonly approvals: Repository<ExpenseApproval>,
    @InjectRepository(GivingRecord) private readonly givingRecords: Repository<GivingRecord>,
    @InjectRepository(FinancialReportDetail) private readonly reportDetails: Repository<FinancialReportDetail>,
    private readonly audit: AuditService,
    private readonly accounts: AccountService,
  ) {}

  async listGiving() {
    const records = await this.givingRecords.find({ order: { receivedDate: 'DESC', createdAt: 'DESC' }, take: 1000 });
    return records.map((record) => this.presentGiving(record));
  }

  async recordGiving(dto: RecordGivingDto, actor: AuthenticatedUser) {
    return this.givingRecords.manager.transaction(async (manager) => {
      const repository = manager.getRepository(GivingRecord);
      const record = await repository.save(repository.create({
        fund: dto.fund.trim(),
        amount: dto.amount.toFixed(2),
        receivedDate: dto.date,
        paymentMethod: dto.paymentMethod?.trim() || null,
        reference: dto.reference?.trim() || null,
        recordedById: actor.id,
      }));
      await this.audit.record({
        actorUserId: actor.id,
        action: 'finance.giving.recorded',
        entityType: 'giving_record',
        entityId: record.id,
        details: { amount: record.amount, fund: record.fund, date: record.receivedDate },
      }, manager);
      return this.presentGiving(record);
    });
  }

  async listReportDetails() {
    const details = await this.reportDetails.find({
      relations: { reviewedBy: true },
      order: { periodKey: 'DESC' },
    });
    return details.map((detail) => this.presentReportDetails(detail));
  }

  async saveReportDetails(dto: SaveReportDetailsDto, actor: AuthenticatedUser) {
    return this.reportDetails.manager.transaction(async (manager) => {
      const repository = manager.getRepository(FinancialReportDetail);
      await repository.upsert({
        periodKey: dto.periodKey,
        openingBalance: dto.openingBalance.toFixed(2),
        closingCash: dto.closingCash.toFixed(2),
        closingBank: dto.closingBank.toFixed(2),
        notes: dto.notes.trim(),
        reviewedById: actor.id,
      }, ['periodKey']);
      const detail = await repository.findOneOrFail({
        where: { periodKey: dto.periodKey },
        relations: { reviewedBy: true },
      });
      await this.audit.record({
        actorUserId: actor.id,
        action: 'finance.report_details.saved',
        entityType: 'financial_report_detail',
        entityId: detail.id,
        details: { periodKey: detail.periodKey },
      }, manager);
      return this.presentReportDetails(detail);
    });
  }

  async listLeaders() {
    const users = await this.users.find({
      where: LEADER_ROLES.map((role) => ({ role })),
      order: { fullName: 'ASC' },
    });
    return users.map(({ id, fullName, email, role, isActive, createdAt }) => ({ id, fullName, email, role, isActive, createdAt }));
  }

  async createLeader(dto: CreateLeaderUserDto, actor: AuthenticatedUser) {
    return this.accounts.invite(dto, actor);
  }

  async updateLeaderActive(id: string, dto: UpdateLeaderActiveDto, actor: AuthenticatedUser) {
    const pending = !dto.isActive
      ? await this.approvals.count({ where: { leaderId: id, decision: 'pending' } })
      : 0;
    if (pending > 0) throw new ConflictException('This leader has pending expense approvals. Resolve them before deactivating the account.');
    return this.accounts.setLeaderActive(id, dto.isActive, actor);
  }

  async listExpenseRequests(actor: AuthenticatedUser) {
    const requests = await this.requests.find({
      relations: { requestedBy: true, paidBy: true, approvals: { leader: true } },
      order: { createdAt: 'DESC' },
    });
    return requests.map((request) => ({
      ...this.presentRequest(request),
      canApprove: request.status === 'pending'
        && request.requestedById !== actor.id
        && request.approvals.some((approval) => approval.leaderId === actor.id && approval.decision === 'pending'),
      canRecordPayment: actor.role === 'administrator' || actor.role === 'elder' || actor.role === 'deacon',
    }));
  }

  async createExpenseRequest(dto: CreateExpenseRequestDto, actor: AuthenticatedUser) {
    return this.requests.manager.transaction(async (manager) => {
      const leaders = await manager.getRepository(User).createQueryBuilder('user')
        .setLock('pessimistic_read')
        .where('user.isActive = :active', { active: true })
        .andWhere('user.role IN (:...roles)', { roles: LEADER_ROLES })
        .andWhere('user.id != :requesterId', { requesterId: actor.id })
        .orderBy('user.id', 'ASC')
        .getMany();
      if (leaders.length === 0) throw new BadRequestException('No active leaders are available to approve this request. Ask an administrator to set up eligible leader accounts.');
      const requestRepository = manager.getRepository(ExpenseRequest);
      const request = await requestRepository.save(requestRepository.create({
        category: dto.category.trim(),
        description: dto.description.trim(),
        payee: dto.payee.trim(),
        amount: dto.amount.toFixed(2),
        neededBy: dto.neededBy,
        status: 'pending',
        requestedById: actor.id,
      }));
      const approvalRepository = manager.getRepository(ExpenseApproval);
      const approvals = leaders.map((leader) => approvalRepository.create({
        expenseRequestId: request.id,
        leaderId: leader.id,
        decision: 'pending',
      }));
      await approvalRepository.save(approvals);
      await this.audit.record({
        actorUserId: actor.id,
        action: 'finance.expense.requested',
        entityType: 'expense_request',
        entityId: request.id,
        details: { amount: request.amount, category: request.category, requiredApprovers: leaders.length },
      }, manager);
      return this.presentRequest({
        ...request,
        requestedBy: { id: actor.id, fullName: actor.name, email: actor.email } as User,
        paidBy: null,
        approvals: approvals.map((approval, index) => ({ ...approval, leader: leaders[index] })),
      });
    });
  }

  async decideExpense(id: string, dto: DecideExpenseDto, actor: AuthenticatedUser) {
    return this.requests.manager.transaction(async (manager) => {
      const request = await manager.getRepository(ExpenseRequest).createQueryBuilder('request')
        .leftJoinAndSelect('request.requestedBy', 'requester')
        .leftJoinAndSelect('request.approvals', 'approval')
        .leftJoinAndSelect('approval.leader', 'leader')
        .setLock('pessimistic_write', undefined, ['request'])
        .where('request.id = :id', { id })
        .getOne();
      if (!request) throw new NotFoundException('Expense request not found');
      if (request.status !== 'pending') throw new ConflictException('This expense request is no longer awaiting approval');
      if (request.requestedById === actor.id) throw new BadRequestException('You cannot approve or reject your own request');
      const vote = request.approvals.find((approval) => approval.leaderId === actor.id);
      if (!vote) throw new BadRequestException('You are not one of the leaders assigned to approve this request');
      if (vote.decision !== 'pending') throw new ConflictException('You have already responded to this request');
      if (dto.decision === 'rejected' && !dto.comment?.trim()) throw new BadRequestException('Add a reason when rejecting a request');
      vote.decision = dto.decision;
      vote.comment = dto.comment?.trim() || null;
      vote.decidedAt = new Date();
      await manager.getRepository(ExpenseApproval).save(vote);
      if (dto.decision === 'rejected') {
        request.status = 'rejected';
        await manager.getRepository(ExpenseApproval).createQueryBuilder()
          .update()
          .set({ decision: 'not_required' })
          .where('expense_request_id = :requestId AND decision = :pending AND id != :voteId', {
            requestId: request.id,
            pending: 'pending',
            voteId: vote.id,
          })
          .execute();
      } else if (request.approvals.every((approval) => approval.decision === 'approved' || approval.id === vote.id)) {
        request.status = 'approved';
      }
      await manager.getRepository(ExpenseRequest).save(request);
      await this.audit.record({
        actorUserId: actor.id,
        action: `finance.expense.${dto.decision}`,
        entityType: 'expense_request',
        entityId: request.id,
        details: { comment: vote.comment, status: request.status },
      }, manager);
      return this.presentRequest({ ...request, approvals: request.approvals.map((approval) => approval.id === vote.id ? { ...vote, leader: approval.leader } : approval) });
    });
  }

  async recordPayment(id: string, dto: RecordExpensePaymentDto, actor: AuthenticatedUser) {
    return this.requests.manager.transaction(async (manager) => {
      const repository = manager.getRepository(ExpenseRequest);
      const request = await repository.createQueryBuilder('request')
        .leftJoinAndSelect('request.requestedBy', 'requester')
        .leftJoinAndSelect('request.approvals', 'approval')
        .leftJoinAndSelect('approval.leader', 'leader')
        .setLock('pessimistic_write', undefined, ['request'])
        .where('request.id = :id', { id })
        .getOne();
      if (!request) throw new NotFoundException('Expense request not found');
      if (request.status !== 'approved') throw new ConflictException('Only a fully approved request can be paid');
      request.status = 'paid';
      request.paymentMethod = dto.paymentMethod;
      request.paymentReference = dto.paymentReference?.trim() || null;
      request.paidAt = new Date();
      request.paidById = actor.id;
      await repository.save(request);
      await this.audit.record({
        actorUserId: actor.id,
        action: 'finance.expense.paid',
        entityType: 'expense_request',
        entityId: request.id,
        details: { amount: request.amount, paymentMethod: request.paymentMethod },
      }, manager);
      return this.presentRequest({ ...request, paidBy: { id: actor.id, fullName: actor.name, email: actor.email } as User });
    });
  }

  private presentRequest(request: ExpenseRequest) {
    return {
      id: request.id,
      category: request.category,
      description: request.description,
      payee: request.payee,
      amount: Number(request.amount),
      neededBy: request.neededBy,
      status: request.status,
      requestedBy: request.requestedBy ? { id: request.requestedBy.id, fullName: request.requestedBy.fullName, email: request.requestedBy.email } : null,
      approvals: (request.approvals ?? []).map((approval) => ({
        id: approval.id,
        decision: approval.decision,
        comment: approval.comment,
        decidedAt: approval.decidedAt,
        leader: approval.leader ? { id: approval.leader.id, fullName: approval.leader.fullName, email: approval.leader.email, role: approval.leader.role } : null,
      })),
      paymentMethod: request.paymentMethod,
      paymentReference: request.paymentReference,
      paidAt: request.paidAt,
      paidBy: request.paidBy ? { id: request.paidBy.id, fullName: request.paidBy.fullName } : null,
      createdAt: request.createdAt,
    };
  }

  private presentGiving(record: GivingRecord) {
    return {
      id: record.id,
      fund: record.fund,
      amount: Number(record.amount),
      date: record.receivedDate,
      paymentMethod: record.paymentMethod,
      reference: record.reference,
      recordedById: record.recordedById,
      createdAt: record.createdAt,
    };
  }

  private presentReportDetails(detail: FinancialReportDetail) {
    return {
      id: detail.id,
      periodKey: detail.periodKey,
      openingBalance: Number(detail.openingBalance),
      closingCash: Number(detail.closingCash),
      closingBank: Number(detail.closingBank),
      notes: detail.notes,
      reviewedBy: detail.reviewedBy ? { id: detail.reviewedBy.id, fullName: detail.reviewedBy.fullName } : null,
      createdAt: detail.createdAt,
      updatedAt: detail.updatedAt,
    };
  }
}
