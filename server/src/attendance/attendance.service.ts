import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, QueryFailedError, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../auth/auth.types';
import { AttendanceCheckIn } from '../database/entities/attendance-check-in.entity';
import { AttendanceRecord } from '../database/entities/attendance-record.entity';
import { AttendanceServiceRecord } from '../database/entities/attendance-service.entity';
import { MemberGuardian } from '../database/entities/member-guardian.entity';
import { Member } from '../database/entities/member.entity';
import { CheckInDto } from './dto/check-in.dto';
import { CheckOutDto } from './dto/check-out.dto';
import { RecordAttendanceDto } from './dto/record-attendance.dto';

@Injectable()
export class AttendanceService {
  constructor(
    @InjectRepository(AttendanceRecord) private readonly records: Repository<AttendanceRecord>,
    @InjectRepository(AttendanceCheckIn) private readonly checkIns: Repository<AttendanceCheckIn>,
    @InjectRepository(AttendanceServiceRecord) private readonly services: Repository<AttendanceServiceRecord>,
    @InjectRepository(MemberGuardian) private readonly guardians: Repository<MemberGuardian>,
    @InjectRepository(Member) private readonly members: Repository<Member>,
    private readonly audit: AuditService,
  ) {}

  async list() {
    const records = await this.records.find({ order: { serviceDate: 'ASC', serviceId: 'ASC' } });
    return records.map((record) => this.present(record));
  }

  async record(dto: RecordAttendanceDto, actor: AuthenticatedUser) {
    const weekday = new Date(`${dto.date}T12:00:00Z`).getUTCDay();
    const expectedWeekday = dto.serviceId === 'sunday' ? 0 : dto.serviceId === 'wednesday' ? 3 : 5;
    if (weekday !== expectedWeekday) {
      throw new BadRequestException(`The selected date is not a ${dto.serviceId} service day`);
    }
    if (!!dto.inPerson !== !!dto.zoom) {
      throw new BadRequestException('Provide both in-person and Zoom breakdowns, or neither');
    }
    if (dto.inPerson && dto.zoom) {
      const groups = [dto.inPerson, dto.zoom];
      if (groups.some((group) => group.visitors > group.men + group.women + group.children)) {
        throw new BadRequestException('Visitors must be included in the men, women, or children counts');
      }
      const breakdownTotal = groups.reduce((sum, group) => sum + group.men + group.women + group.children, 0);
      if (dto.count !== breakdownTotal) {
        throw new BadRequestException('Total attendance must equal the in-person and Zoom group counts');
      }
    }

    return this.records.manager.transaction(async (manager) => {
      const repository = manager.getRepository(AttendanceRecord);
      const existing = await repository.findOneBy({ serviceId: dto.serviceId, serviceDate: dto.date });
      await repository.upsert({
        serviceId: dto.serviceId,
        serviceDate: dto.date,
        count: dto.count,
        inPerson: dto.inPerson ?? null,
        zoom: dto.zoom ?? null,
        recordedById: actor.id,
      }, ['serviceId', 'serviceDate']);
      const record = await repository.findOneByOrFail({ serviceId: dto.serviceId, serviceDate: dto.date });
      await this.audit.record({
        actorUserId: actor.id,
        action: existing ? 'attendance.updated' : 'attendance.recorded',
        entityType: 'attendance_record',
        entityId: record.id,
        details: {
          serviceId: record.serviceId,
          date: record.serviceDate,
          count: record.count,
          inPerson: record.inPerson,
          zoom: record.zoom,
        },
      }, manager);
      return this.present(record);
    });
  }

  async listCheckIns(serviceId: string, date: string) {
    this.validateServiceDate(serviceId, date);
    const service = await this.services.findOneBy({ serviceId, serviceDate: date });
    const members = await this.members.find({
      where: [{ status: 'active' }, { status: 'new_here' }],
      relations: { household: true },
      order: { fullName: 'ASC' },
    });
    const guardianRows = members.length
      ? await this.guardians.find({ where: members.map((member) => ({ memberId: member.id })), relations: { guardian: true } })
      : [];
    const memberGuardians = new Map<string, { id: string; name: string }[]>();
    for (const row of guardianRows) {
      const current = memberGuardians.get(row.memberId) ?? [];
      current.push({ id: row.guardianMemberId, name: row.guardian.fullName });
      memberGuardians.set(row.memberId, current);
    }
    const checkIns = service ? await this.checkIns.find({
      where: { serviceId: service.id },
      relations: { member: true, pickedUpBy: true },
      order: { checkedInAt: 'DESC' },
    }) : [];
    return {
      service: service ? { id: service.id, serviceId: service.serviceId, date: service.serviceDate } : null,
      roster: members.map((member) => ({
        id: member.id,
        name: member.fullName,
        householdId: member.householdId,
        household: member.household?.name ?? null,
        guardians: memberGuardians.get(member.id) ?? [],
      })),
      checkIns: checkIns.map((checkIn) => this.presentCheckIn(checkIn)),
    };
  }

  async checkIn(dto: CheckInDto, actor: AuthenticatedUser) {
    this.validateServiceDate(dto.serviceId, dto.date);
    if (!!dto.memberId === !!dto.visitorName) {
      throw new BadRequestException('Check in either a member or a visitor, not both');
    }
    if (dto.visitorName !== undefined && dto.visitorName.trim().length < 2) {
      throw new BadRequestException('Enter the visitor’s name');
    }
    return this.checkIns.manager.transaction(async (manager) => {
      const serviceRepository = manager.getRepository(AttendanceServiceRecord);
      await serviceRepository.upsert({ serviceDate: dto.date, serviceId: dto.serviceId, createdById: actor.id }, ['serviceDate', 'serviceId']);
      const service = await serviceRepository.findOneByOrFail({ serviceDate: dto.date, serviceId: dto.serviceId });
      let member: Member | null = null;
      if (dto.memberId) {
        member = await manager.getRepository(Member).findOneBy({ id: dto.memberId });
        if (!member || member.status === 'inactive') throw new NotFoundException('Active member not found');
      }
      const checkIn = await manager.getRepository(AttendanceCheckIn).save(manager.getRepository(AttendanceCheckIn).create({
        serviceId: service.id,
        memberId: member?.id ?? null,
        visitorName: member ? null : dto.visitorName!.trim(),
        checkedInById: actor.id,
        checkedOutById: null,
        checkedOutAt: null,
        pickedUpByMemberId: null,
      }));
      await this.audit.record({
        actorUserId: actor.id,
        action: member ? 'attendance.member.checked_in' : 'attendance.visitor.checked_in',
        entityType: 'attendance_check_in',
        entityId: checkIn.id,
        details: { serviceId: dto.serviceId, date: dto.date, memberId: member?.id ?? null },
      }, manager);
      return this.presentCheckIn({ ...checkIn, member, pickedUpBy: null });
    }).catch((error: unknown) => {
      if (error instanceof QueryFailedError && (error as QueryFailedError & { driverError?: { code?: string } }).driverError?.code === '23505') {
        throw new ConflictException('This member is already checked in for the selected service');
      }
      throw error;
    });
  }

  async checkOut(id: string, dto: CheckOutDto, actor: AuthenticatedUser) {
    return this.checkIns.manager.transaction(async (manager) => {
      const repository = manager.getRepository(AttendanceCheckIn);
      const checkIn = await repository.createQueryBuilder('checkIn')
        .setLock('pessimistic_write')
        .leftJoinAndSelect('checkIn.member', 'member')
        .where('checkIn.id = :id', { id })
        .getOne();
      if (!checkIn) throw new NotFoundException('Check-in record not found');
      if (checkIn.checkedOutAt) throw new ConflictException('This check-in has already been checked out');

      let guardian: Member | null = null;
      if (checkIn.memberId) {
        const authorized = await manager.getRepository(MemberGuardian).find({
          where: { memberId: checkIn.memberId },
          relations: { guardian: true },
        });
        if (authorized.length) {
          if (!dto.guardianMemberId) throw new BadRequestException('Select an authorized guardian before checking out this member');
          const match = authorized.find((row) => row.guardianMemberId === dto.guardianMemberId && row.guardian.status !== 'inactive');
          if (!match) throw new BadRequestException('The selected person is not an authorized guardian');
          guardian = match.guardian;
        } else if (dto.guardianMemberId) {
          throw new BadRequestException('This member has no authorized guardian on record');
        }
      } else if (dto.guardianMemberId) {
        throw new BadRequestException('A visitor check-out does not accept a member guardian');
      }
      checkIn.checkedOutById = actor.id;
      checkIn.checkedOutAt = new Date();
      checkIn.pickedUpByMemberId = guardian?.id ?? null;
      await repository.save(checkIn);
      await this.audit.record({
        actorUserId: actor.id,
        action: 'attendance.checked_out',
        entityType: 'attendance_check_in',
        entityId: checkIn.id,
        details: { memberId: checkIn.memberId, guardianMemberId: guardian?.id ?? null },
      }, manager);
      return this.presentCheckIn({ ...checkIn, pickedUpBy: guardian });
    });
  }

  async addGuardian(memberId: string, guardianMemberId: string, actor: AuthenticatedUser) {
    if (memberId === guardianMemberId) throw new BadRequestException('A member cannot be their own guardian');
    return this.guardians.manager.transaction(async (manager) => {
      const members = manager.getRepository(Member);
      const [member, guardian] = await Promise.all([
        members.findOneBy({ id: memberId }),
        members.findOneBy({ id: guardianMemberId }),
      ]);
      if (!member || !guardian || member.status === 'inactive' || guardian.status === 'inactive') {
        throw new NotFoundException('Active member not found');
      }
      if (!member.householdId || member.householdId !== guardian.householdId) {
        throw new BadRequestException('Authorized guardians must belong to the same household');
      }
      try {
        const row = await manager.getRepository(MemberGuardian).save(manager.getRepository(MemberGuardian).create({
          memberId,
          guardianMemberId,
          createdById: actor.id,
        }));
        await this.audit.record({
          actorUserId: actor.id,
          action: 'attendance.guardian.added',
          entityType: 'member',
          entityId: memberId,
          details: { guardianMemberId },
        }, manager);
        return { memberId, guardianMemberId, guardianName: guardian.fullName, createdAt: row.createdAt };
      } catch (error) {
        if (error instanceof QueryFailedError && (error as QueryFailedError & { driverError?: { code?: string } }).driverError?.code === '23505') {
          throw new ConflictException('This guardian is already authorized for the member');
        }
        throw error;
      }
    });
  }

  async removeGuardian(memberId: string, guardianMemberId: string, actor: AuthenticatedUser) {
    return this.guardians.manager.transaction(async (manager) => {
      const repository = manager.getRepository(MemberGuardian);
      const relation = await repository.findOneBy({ memberId, guardianMemberId });
      if (!relation) throw new NotFoundException('Authorized guardian relation not found');
      const activeCheckIns = await manager.getRepository(AttendanceCheckIn).countBy({ memberId, checkedOutAt: IsNull() });
      if (activeCheckIns > 0) throw new ConflictException('Check out this member before changing their authorized guardians');
      await repository.remove(relation);
      await this.audit.record({
        actorUserId: actor.id,
        action: 'attendance.guardian.removed',
        entityType: 'member',
        entityId: memberId,
        details: { guardianMemberId },
      }, manager);
      return { success: true };
    });
  }

  private validateServiceDate(serviceId: string, date: string) {
    if (!['sunday', 'wednesday', 'friday'].includes(serviceId) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestException('Choose a supported service and a valid date');
    }
    const parsedDate = new Date(`${date}T12:00:00Z`);
    if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
      throw new BadRequestException('Choose a valid service date');
    }
    const expectedWeekday = serviceId === 'sunday' ? 0 : serviceId === 'wednesday' ? 3 : 5;
    if (parsedDate.getUTCDay() !== expectedWeekday) {
      throw new BadRequestException(`The selected date is not a ${serviceId} service day`);
    }
  }

  private presentCheckIn(checkIn: AttendanceCheckIn & { member?: Member | null; pickedUpBy?: Member | null }) {
    return {
      id: checkIn.id,
      memberId: checkIn.memberId,
      memberName: checkIn.member?.fullName ?? null,
      visitorName: checkIn.visitorName,
      checkedInById: checkIn.checkedInById,
      checkedInAt: checkIn.checkedInAt,
      checkedOutById: checkIn.checkedOutById,
      checkedOutAt: checkIn.checkedOutAt,
      pickedUpByMemberId: checkIn.pickedUpByMemberId,
      pickedUpByName: checkIn.pickedUpBy?.fullName ?? null,
    };
  }

  private present(record: AttendanceRecord) {
    return {
      id: record.id,
      serviceId: record.serviceId,
      date: record.serviceDate,
      count: record.count,
      inPerson: record.inPerson,
      zoom: record.zoom,
      recordedById: record.recordedById,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }
}
