import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../auth/auth.types';
import { Broadcast, BroadcastKind, BroadcastStatus } from '../database/entities/broadcast.entity';
import { BroadcastRecipient } from '../database/entities/broadcast-recipient.entity';
import { MemberChannelConsent } from '../database/entities/member-channel-consent.entity';
import { Member } from '../database/entities/member.entity';
import { ContactEncryptionService } from '../security/contact-encryption.service';
import { NotificationService } from '../notifications/notification.service';
import { CreateBroadcastDto } from './dto/create-broadcast.dto';

type Channel = MemberChannelConsent['channel'];

@Injectable()
export class CommunicationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CommunicationsService.name);
  private dispatchTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    @InjectRepository(Broadcast) private readonly broadcasts: Repository<Broadcast>,
    @InjectRepository(BroadcastRecipient) private readonly recipients: Repository<BroadcastRecipient>,
    @InjectRepository(Member) private readonly members: Repository<Member>,
    @InjectRepository(MemberChannelConsent) private readonly consents: Repository<MemberChannelConsent>,
    private readonly audit: AuditService,
    private readonly encryption: ContactEncryptionService,
    private readonly notifications: NotificationService,
  ) {}

  onModuleInit() {
    this.dispatchTimer = setInterval(() => {
      void this.dispatchDue().catch((error: unknown) => {
        this.logger.error('Broadcast dispatcher failed', error instanceof Error ? error.stack : undefined);
      });
    }, 30_000);
    this.dispatchTimer.unref();
  }

  onModuleDestroy() {
    if (this.dispatchTimer) clearInterval(this.dispatchTimer);
  }

  async list() {
    const records = await this.broadcasts.find({
      relations: { recipients: true },
      order: { createdAt: 'DESC' },
      take: 100,
    });
    return records.map((broadcast) => this.present(broadcast));
  }

  async create(dto: CreateBroadcastDto, actor: AuthenticatedUser) {
    const scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    if (scheduledAt && scheduledAt.getTime() <= Date.now()) {
      throw new BadRequestException('Scheduled broadcasts must be set for a future time');
    }
    if (dto.audienceType === 'ministry_group' && !dto.audienceValue?.trim()) {
      throw new BadRequestException('Choose a ministry group for this audience');
    }

    return this.broadcasts.manager.transaction(async (manager) => {
      const memberQuery = manager.getRepository(Member).createQueryBuilder('member')
        .addSelect('member.phoneCiphertext')
        .addSelect('member.emailCiphertext')
        .where('member.status != :inactive', { inactive: 'inactive' });
      if (dto.audienceType === 'ministry_group') {
        memberQuery.andWhere('member.ministryGroup = :group', { group: dto.audienceValue!.trim() });
      }
      const members = await memberQuery.getMany();
      if (members.length === 0) throw new BadRequestException('No members match this audience');

      const events = await manager.getRepository(MemberChannelConsent).find({
        where: { memberId: In(members.map((member) => member.id)), channel: In(dto.channels) },
        order: { recordedAt: 'DESC', id: 'DESC' },
      });
      const latest = new Map<string, MemberChannelConsent>();
      for (const event of events) {
        const key = `${event.memberId}:${event.channel}`;
        if (!latest.has(key)) latest.set(key, event);
      }

      const recipientRows: Partial<BroadcastRecipient>[] = [];
      for (const member of members) {
        for (const channel of dto.channels) {
          const hasAddress = channel === 'email' ? !!member.emailCiphertext : !!member.phoneCiphertext;
          if (hasAddress && latest.get(`${member.id}:${channel}`)?.decision === 'opted_in') {
            recipientRows.push({ memberId: member.id, channel, status: 'queued' });
          }
        }
      }
      if (recipientRows.length === 0) {
        throw new BadRequestException('No members with a current channel opt-in and contact address match this audience');
      }

      const repository = manager.getRepository(Broadcast);
      const broadcast = await repository.save(repository.create({
        title: dto.title.trim(),
        body: dto.body.trim(),
        kind: dto.kind as BroadcastKind,
        audienceType: dto.audienceType,
        audienceValue: dto.audienceType === 'all' ? null : dto.audienceValue!.trim(),
        status: scheduledAt ? 'scheduled' : 'queued',
        scheduledAt,
        createdBy: actor.id,
      }));
      const savedRecipients = await manager.getRepository(BroadcastRecipient).save(
        recipientRows.map((recipient) => manager.getRepository(BroadcastRecipient).create({
          ...recipient,
          broadcastId: broadcast.id,
        })),
      );
      await this.audit.record({
        actorUserId: actor.id,
        action: scheduledAt ? 'broadcast.scheduled' : 'broadcast.queued',
        entityType: 'broadcast',
        entityId: broadcast.id,
        details: { kind: broadcast.kind, audienceType: broadcast.audienceType, channels: dto.channels, recipientCount: savedRecipients.length },
      }, manager);
      return this.present({ ...broadcast, recipients: savedRecipients });
    });
  }

  async cancel(id: string, actor: AuthenticatedUser) {
    return this.broadcasts.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Broadcast);
      const broadcast = await repository.createQueryBuilder('broadcast')
        .setLock('pessimistic_write')
        .where('broadcast.id = :id', { id })
        .getOne();
      if (!broadcast) throw new NotFoundException('Broadcast not found');
      broadcast.recipients = await manager.getRepository(BroadcastRecipient).findBy({ broadcastId: id });
      if (!['draft', 'scheduled', 'queued'].includes(broadcast.status)) {
        throw new ConflictException('This broadcast can no longer be cancelled');
      }
      broadcast.status = 'cancelled';
      for (const recipient of broadcast.recipients) {
        if (recipient.status === 'queued') recipient.status = 'cancelled';
      }
      await manager.getRepository(BroadcastRecipient).save(broadcast.recipients);
      await repository.save(broadcast);
      await this.audit.record({
        actorUserId: actor.id,
        action: 'broadcast.cancelled',
        entityType: 'broadcast',
        entityId: broadcast.id,
      }, manager);
      return this.present(broadcast);
    });
  }

  async retry(id: string, actor: AuthenticatedUser) {
    return this.broadcasts.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Broadcast);
      const broadcast = await repository.createQueryBuilder('broadcast')
        .setLock('pessimistic_write')
        .where('broadcast.id = :id', { id })
        .getOne();
      if (!broadcast) throw new NotFoundException('Broadcast not found');
      if (!['failed', 'completed'].includes(broadcast.status)) {
        throw new ConflictException('Only completed broadcasts with failed recipients can be retried');
      }
      const recipients = manager.getRepository(BroadcastRecipient);
      const failedCount = await recipients.countBy({ broadcastId: id, status: 'failed' });
      if (failedCount === 0) throw new ConflictException('This broadcast has no failed recipients to retry');
      await recipients.createQueryBuilder()
        .update()
        .set({ status: 'queued', failureReason: null })
        .where('broadcast_id = :id AND status = :status', { id, status: 'failed' })
        .execute();
      broadcast.status = 'queued';
      await repository.save(broadcast);
      await this.audit.record({
        actorUserId: actor.id,
        action: 'broadcast.delivery.retried',
        entityType: 'broadcast',
        entityId: broadcast.id,
        details: { recipientCount: failedCount },
      }, manager);
      return this.present({ ...broadcast, recipients: await recipients.findBy({ broadcastId: id }) });
    });
  }

  async dispatchDue() {
    for (let count = 0; count < 10; count += 1) {
      const claimed = await this.claimBroadcast();
      if (!claimed) return;
      await this.dispatchBroadcast(claimed);
    }
  }

  private async claimBroadcast() {
    return this.broadcasts.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Broadcast);
      const broadcast = await repository.createQueryBuilder('broadcast')
        .setLock('pessimistic_write')
        .where(`broadcast.status = :queued OR (broadcast.status = :scheduled AND broadcast.scheduledAt <= now())`, {
          queued: 'queued',
          scheduled: 'scheduled',
        })
        .orderBy('broadcast.createdAt', 'ASC')
        .getOne();
      if (!broadcast) return null;
      broadcast.status = 'sending';
      await repository.save(broadcast);
      return broadcast;
    });
  }

  private async dispatchBroadcast(broadcast: Broadcast) {
    const repository = this.recipients;
    const recipients = await repository.createQueryBuilder('recipient')
      .leftJoinAndSelect('recipient.member', 'member')
      .addSelect('member.phoneCiphertext')
      .addSelect('member.emailCiphertext')
      .where('recipient.broadcastId = :broadcastId AND recipient.status = :status', {
        broadcastId: broadcast.id,
        status: 'queued',
      })
      .orderBy('recipient.createdAt', 'ASC')
      .getMany();

    for (const recipient of recipients) {
      const latestConsent = await this.consents.findOne({
        where: { memberId: recipient.memberId, channel: recipient.channel },
        order: { recordedAt: 'DESC', id: 'DESC' },
      });
      if (latestConsent?.decision !== 'opted_in') {
        recipient.status = 'cancelled';
        recipient.failureReason = null;
        await repository.save(recipient);
        continue;
      }

      recipient.status = 'sending';
      recipient.failureReason = null;
      recipient.attemptCount += 1;
      recipient.lastAttemptAt = new Date();
      await repository.save(recipient);
      try {
        const address = recipient.channel === 'email'
          ? this.encryption.decrypt(recipient.member.emailCiphertext)
          : this.encryption.decrypt(recipient.member.phoneCiphertext);
        if (!address) throw new Error('Recipient address is unavailable');
        const providerMessageId = recipient.channel === 'email'
          ? await this.notifications.sendEmail({
            to: address,
            subject: broadcast.title,
            text: broadcast.body,
            idempotencyKey: `broadcast-${recipient.id}`,
          })
          : await this.notifications.sendText({ to: address, body: `${broadcast.title}: ${broadcast.body}`, channel: recipient.channel });
        recipient.providerMessageId = providerMessageId;
        recipient.status = 'sent';
        recipient.sentAt = new Date();
      } catch (error) {
        recipient.status = 'failed';
        recipient.failureReason = error instanceof Error ? error.message.slice(0, 1000) : 'Provider delivery failed';
      }
      await repository.save(recipient);
    }

    await this.broadcasts.manager.transaction(async (manager) => {
      const statuses = await manager.getRepository(BroadcastRecipient).findBy({ broadcastId: broadcast.id });
      const hasQueued = statuses.some((recipient) => ['queued', 'sending'].includes(recipient.status));
      const hasFailed = statuses.some((recipient) => recipient.status === 'failed' || recipient.status === 'undelivered');
      const current = await manager.getRepository(Broadcast).findOneByOrFail({ id: broadcast.id });
      if (hasQueued) {
        current.status = 'queued';
      } else {
        current.status = hasFailed ? 'failed' : 'completed';
      }
      await manager.getRepository(Broadcast).save(current);
      if (broadcast.createdBy && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(broadcast.createdBy)) {
        await this.audit.record({
          actorUserId: broadcast.createdBy,
          action: current.status === 'failed' ? 'broadcast.delivery.failed' : 'broadcast.delivery.completed',
          entityType: 'broadcast',
          entityId: broadcast.id,
          details: {
            sent: statuses.filter((recipient) => recipient.status === 'sent' || recipient.status === 'delivered').length,
            failed: statuses.filter((recipient) => recipient.status === 'failed' || recipient.status === 'undelivered').length,
            cancelled: statuses.filter((recipient) => recipient.status === 'cancelled').length,
          },
        }, manager);
      } else {
        this.logger.warn(`Broadcast ${broadcast.id} has no valid creator ID for its delivery audit event`);
      }
    });
  }

  private present(broadcast: Broadcast & { recipients?: BroadcastRecipient[] }) {
    const recipients = broadcast.recipients ?? [];
    const recipientsByChannel: Partial<Record<Channel, number>> = {};
    for (const recipient of recipients) {
      recipientsByChannel[recipient.channel] = (recipientsByChannel[recipient.channel] ?? 0) + 1;
    }
    return {
      id: broadcast.id,
      title: broadcast.title,
      kind: broadcast.kind,
      audienceType: broadcast.audienceType,
      audienceValue: broadcast.audienceValue,
      channels: [...new Set(recipients.map((recipient) => recipient.channel))],
      recipientCount: new Set(recipients.map((recipient) => recipient.memberId)).size,
      recipientsByChannel,
      deliveryCounts: recipients.reduce<Record<string, number>>((counts, recipient) => {
        counts[recipient.status] = (counts[recipient.status] ?? 0) + 1;
        return counts;
      }, {}),
      status: broadcast.status as BroadcastStatus,
      scheduledAt: broadcast.scheduledAt,
      createdAt: broadcast.createdAt,
    };
  }
}
