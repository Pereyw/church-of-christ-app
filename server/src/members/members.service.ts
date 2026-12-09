import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { ContactEncryptionService } from '../security/contact-encryption.service';
import { MemberChannelConsent } from '../database/entities/member-channel-consent.entity';
import { Household } from '../database/entities/household.entity';
import { Member, MemberStatus } from '../database/entities/member.entity';
import { AuthenticatedUser } from '../auth/auth.types';
import { CreateMemberDto } from './dto/create-member.dto';
import { RecordConsentDto } from './dto/record-consent.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import { DataSource, EntityManager } from 'typeorm';

export type MemberResponse = {
  id: string;
  fullName: string;
  ministryGroup: string;
  role: string;
  status: MemberStatus;
  household: { id: string; name: string } | null;
  phone: string | null;
  email: string | null;
  consentedChannels: string[];
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class MembersService {
  constructor(
    @InjectRepository(Member) private readonly members: Repository<Member>,
    @InjectRepository(Household) private readonly households: Repository<Household>,
    @InjectRepository(MemberChannelConsent) private readonly consents: Repository<MemberChannelConsent>,
    private readonly encryption: ContactEncryptionService,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  async list(limit: number, offset: number): Promise<{ items: MemberResponse[]; total: number }> {
    const boundedLimit = Math.min(Math.max(limit, 1), 100);
    const boundedOffset = Math.max(offset, 0);
    const query = this.members.createQueryBuilder('member')
      .leftJoinAndSelect('member.household', 'household')
      .addSelect('member.phoneCiphertext')
      .addSelect('member.emailCiphertext')
      .orderBy('member.fullName', 'ASC')
      .take(boundedLimit)
      .skip(boundedOffset);
    const [members, total] = await query.getManyAndCount();
    return { items: await this.toResponses(members), total };
  }

  async listHouseholds() {
    const rows = await this.households.createQueryBuilder('household')
      .leftJoin('household.members', 'member')
      .select('household.id', 'id')
      .addSelect('household.name', 'name')
      .addSelect('COUNT(member.id)::int', 'memberCount')
      .addSelect('household.createdAt', 'createdAt')
      .groupBy('household.id')
      .orderBy('household.name', 'ASC')
      .getRawMany<{ id: string; name: string; memberCount: number; createdAt: Date }>();
    return rows;
  }

  async createHousehold(name: string, actor: AuthenticatedUser) {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Household);
      const household = await repository.save(repository.create({ name: name.trim() }));
      await this.audit.record({
        actorUserId: actor.id,
        action: 'household.created',
        entityType: 'household',
        entityId: household.id,
      }, manager);
      return { id: household.id, name: household.name, memberCount: 0, createdAt: household.createdAt };
    });
  }

  async updateHousehold(id: string, name: string, actor: AuthenticatedUser) {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Household);
      const household = await repository.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!household) throw new NotFoundException('Household not found');
      household.name = name.trim();
      await repository.save(household);
      await this.audit.record({
        actorUserId: actor.id,
        action: 'household.updated',
        entityType: 'household',
        entityId: household.id,
      }, manager);
      const memberCount = await manager.getRepository(Member).countBy({ householdId: household.id });
      return { id: household.id, name: household.name, memberCount, createdAt: household.createdAt };
    });
  }

  async removeHousehold(id: string, actor: AuthenticatedUser) {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Household);
      const household = await repository.findOne({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!household) throw new NotFoundException('Household not found');
      const memberCount = await manager.getRepository(Member).countBy({ householdId: id });
      if (memberCount > 0) throw new ConflictException('Move household members before deleting this household');
      await this.audit.record({
        actorUserId: actor.id,
        action: 'household.deleted',
        entityType: 'household',
        entityId: household.id,
        details: { name: household.name },
      }, manager);
      await repository.remove(household);
      return { success: true };
    });
  }

  async get(id: string): Promise<MemberResponse> {
    const member = await this.findWithContact(id);
    return this.toResponse(member);
  }

  async create(dto: CreateMemberDto, actor: AuthenticatedUser): Promise<MemberResponse> {
    return this.dataSource.transaction(async (manager) => {
      await this.assertHouseholdExists(manager, dto.householdId);
      const repository = manager.getRepository(Member);
      const member = await repository.save(repository.create({
        fullName: dto.fullName.trim(),
        ministryGroup: dto.ministryGroup?.trim() || 'Not assigned',
        role: dto.role?.trim() || 'Member',
        status: dto.status ?? 'active',
        householdId: dto.householdId ?? null,
        phoneCiphertext: this.encryption.encrypt(dto.phone),
        emailCiphertext: this.encryption.encrypt(dto.email),
      }));
      await this.audit.record({ actorUserId: actor.id, action: 'member.created', entityType: 'member', entityId: member.id, details: { fields: Object.keys(dto) } }, manager);
      const loaded = await this.findWithContact(member.id, manager);
      return this.toResponse(loaded, manager);
    });
  }

  async update(id: string, dto: UpdateMemberDto, actor: AuthenticatedUser): Promise<MemberResponse> {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Member);
      const member = await this.findWithContact(id, manager);
      if (dto.householdId !== undefined) await this.assertHouseholdExists(manager, dto.householdId);
      if (dto.fullName !== undefined) member.fullName = dto.fullName.trim();
      if (dto.ministryGroup !== undefined) member.ministryGroup = dto.ministryGroup.trim() || 'Not assigned';
      if (dto.role !== undefined) member.role = dto.role.trim() || 'Member';
      if (dto.status !== undefined) member.status = dto.status;
      if (dto.householdId !== undefined) member.householdId = dto.householdId;
      if (dto.phone !== undefined) member.phoneCiphertext = this.encryption.encrypt(dto.phone);
      if (dto.email !== undefined) member.emailCiphertext = this.encryption.encrypt(dto.email);

      await repository.save(member);
      await this.audit.record({ actorUserId: actor.id, action: 'member.updated', entityType: 'member', entityId: member.id, details: { fields: Object.keys(dto) } }, manager);
      return this.toResponse(await this.findWithContact(id, manager), manager);
    });
  }

  async recordConsent(id: string, channel: 'whatsapp' | 'sms' | 'email', dto: RecordConsentDto, actor: AuthenticatedUser) {
    return this.dataSource.transaction(async (manager) => {
      const member = await this.findWithContact(id, manager);
      if (channel === 'email' && !member.emailCiphertext) throw new BadRequestException('An email address is required before recording email consent');
      if ((channel === 'whatsapp' || channel === 'sms') && !member.phoneCiphertext) throw new BadRequestException('A phone number is required before recording this channel consent');

      const repository = manager.getRepository(MemberChannelConsent);
      const consent = await repository.save(repository.create({
        memberId: member.id,
        channel,
        decision: dto.decision,
        source: dto.source,
        evidence: dto.evidenceReference?.trim() || null,
        recordedBy: actor.id,
      }));
      await this.audit.record({
        actorUserId: actor.id,
        action: `member.consent.${dto.decision}`,
        entityType: 'member_channel_consent',
        entityId: consent.id,
        details: { memberId: member.id, channel, source: dto.source },
      }, manager);
      return this.toResponse(member, manager);
    });
  }

  async consentHistory(id: string) {
    const exists = await this.members.exists({ where: { id } });
    if (!exists) throw new NotFoundException('Member not found');
    return this.consents.find({ where: { memberId: id }, order: { recordedAt: 'DESC' } });
  }

  private async assertHouseholdExists(manager: EntityManager, householdId?: string | null): Promise<void> {
    if (householdId === undefined || householdId === null) return;
    const exists = await manager.getRepository(Household).exists({ where: { id: householdId } });
    if (!exists) throw new NotFoundException('Household not found');
  }

  private async findWithContact(id: string, manager = this.dataSource.manager): Promise<Member> {
    const member = await manager.getRepository(Member).createQueryBuilder('member')
      .leftJoinAndSelect('member.household', 'household')
      .addSelect('member.phoneCiphertext')
      .addSelect('member.emailCiphertext')
      .where('member.id = :id', { id })
      .getOne();
    if (!member) throw new NotFoundException('Member not found');
    return member;
  }

  private async toResponses(members: Member[]): Promise<MemberResponse[]> {
    if (members.length === 0) return [];
    const events = await this.consents.find({ where: { memberId: In(members.map((member) => member.id)) }, order: { recordedAt: 'DESC' } });
    const latest = new Map<string, MemberChannelConsent>();
    for (const event of events) {
      const key = `${event.memberId}:${event.channel}`;
      if (!latest.has(key)) latest.set(key, event);
    }
    return Promise.all(members.map((member) => this.toResponse(member, undefined, latest)));
  }

  private async toResponse(member: Member, manager = this.dataSource.manager, preloaded?: Map<string, MemberChannelConsent>): Promise<MemberResponse> {
    const events = preloaded ? undefined : await manager.getRepository(MemberChannelConsent).find({ where: { memberId: member.id }, order: { recordedAt: 'DESC' } });
    const latest = preloaded ?? new Map<string, MemberChannelConsent>();
    for (const event of events ?? []) {
      const key = `${event.memberId}:${event.channel}`;
      if (!latest.has(key)) latest.set(key, event);
    }
    const consentedChannels = (['whatsapp', 'sms', 'email'] as const).filter((channel) => latest.get(`${member.id}:${channel}`)?.decision === 'opted_in');
    return {
      id: member.id,
      fullName: member.fullName,
      ministryGroup: member.ministryGroup,
      role: member.role,
      status: member.status,
      household: member.household ? { id: member.household.id, name: member.household.name } : null,
      phone: this.encryption.decrypt(member.phoneCiphertext),
      email: this.encryption.decrypt(member.emailCiphertext),
      consentedChannels,
      createdAt: member.createdAt,
      updatedAt: member.updatedAt,
    };
  }
}