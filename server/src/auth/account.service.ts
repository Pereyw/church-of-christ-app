import { ConflictException, Injectable, Logger, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'node:crypto';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AccountToken, AccountTokenPurpose } from '../database/entities/account-token.entity';
import { ExpenseApproval } from '../database/entities/expense-approval.entity';
import { RefreshSession } from '../database/entities/refresh-session.entity';
import { User } from '../database/entities/user.entity';
import { NotificationService } from '../notifications/notification.service';
import { PasswordHasher } from './password-hasher';
import { InviteUserDto } from './dto/invite-user.dto';

const LEADER_ROLES: User['role'][] = ['elder', 'deacon', 'ministry_leader'];

@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(AccountToken) private readonly tokens: Repository<AccountToken>,
    @InjectRepository(ExpenseApproval) private readonly approvals: Repository<ExpenseApproval>,
    private readonly hasher: PasswordHasher,
    private readonly notifications: NotificationService,
    private readonly config: ConfigService,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
  ) {}

  async listUsers() {
    const users = await this.users.find({ order: { fullName: 'ASC' } });
    const pendingInvites = await this.tokens.createQueryBuilder('token')
      .select('DISTINCT token.userId', 'userId')
      .where('token.purpose = :purpose AND token.consumedAt IS NULL AND token.expiresAt > now()', { purpose: 'invitation' })
      .getRawMany<{ userId: string }>();
    const pendingIds = new Set(pendingInvites.map(({ userId }) => userId));
    return users.map((user) => ({
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      invitationPending: pendingIds.has(user.id),
      requiresInvitation: !user.isActive && user.mustChangePassword,
      createdAt: user.createdAt,
    }));
  }

  async invite(dto: InviteUserDto, actor: { id: string }) {
    const email = dto.email.trim().toLowerCase();
    if (await this.users.exists({ where: { email } })) throw new ConflictException('An account with that email already exists');
    const temporaryPassword = randomBytes(48).toString('base64url');
    let user: { user: User; token: { rawToken: string; tokenId: string } };
    try {
      user = await this.dataSource.transaction(async (manager) => {
        const repository = manager.getRepository(User);
        const created = await repository.save(repository.create({
          fullName: dto.fullName.trim(),
          email,
          role: dto.role,
          passwordHash: await this.hasher.hash(temporaryPassword),
          isActive: false,
          mustChangePassword: true,
        }));
        const token = await this.createToken(created.id, 'invitation', 72, manager);
        await this.audit.record({
          actorUserId: actor.id,
          action: 'user.invited',
          entityType: 'user',
          entityId: created.id,
          details: { role: created.role, email: created.email },
        }, manager);
        return { user: created, token };
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) throw new ConflictException('An account with that email already exists');
      throw error;
    }
    await this.sendAccountLink(user.user, user.token, 'invitation');
    return { id: user.user.id, email: user.user.email, role: user.user.role, invitationSent: true };
  }

  async resendInvitation(id: string) {
    const user = await this.users.findOneBy({ id });
    if (!user || user.isActive || !user.mustChangePassword) throw new NotFoundException('Pending invitation not found');
    const token = await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(AccountToken).createQueryBuilder()
        .update()
        .set({ consumedAt: new Date() })
        .where('user_id = :id AND purpose = :purpose AND consumed_at IS NULL', { id, purpose: 'invitation' })
        .execute();
      return this.createToken(id, 'invitation', 72, manager);
    });
    await this.sendAccountLink(user, token, 'invitation');
    return { success: true };
  }

  async acceptInvitation(rawToken: string, password: string) {
    await this.consumeToken(rawToken, 'invitation', async (manager, user) => {
      user.passwordHash = await this.hasher.hash(password);
      user.isActive = true;
      user.mustChangePassword = false;
      await manager.getRepository(User).save(user);
      await this.audit.record({
        actorUserId: user.id,
        action: 'user.invitation.accepted',
        entityType: 'user',
        entityId: user.id,
      }, manager);
    });
    return { success: true };
  }

  async requestPasswordReset(emailInput: string): Promise<{ success: true }> {
    const email = emailInput.trim().toLowerCase();
    const user = await this.users.findOneBy({ email, isActive: true });
    if (user) {
      const token = await this.dataSource.transaction(async (manager) => {
        await manager.getRepository(AccountToken).createQueryBuilder()
          .update()
          .set({ consumedAt: new Date() })
          .where('user_id = :id AND purpose = :purpose AND consumed_at IS NULL', { id: user.id, purpose: 'password_reset' })
          .execute();
        return this.createToken(user.id, 'password_reset', 1, manager);
      });
      try {
        await this.sendAccountLink(user, token, 'password_reset');
      } catch (error) {
        this.logger.error(`Password recovery email could not be sent for user ${user.id}`, error instanceof Error ? error.stack : undefined);
      }
    }
    return { success: true };
  }

  async resetPassword(rawToken: string, password: string) {
    await this.consumeToken(rawToken, 'password_reset', async (manager, user) => {
      user.passwordHash = await this.hasher.hash(password);
      user.mustChangePassword = false;
      await manager.getRepository(User).save(user);
      await manager.getRepository(RefreshSession).createQueryBuilder()
        .update()
        .set({ revokedAt: new Date(), lastUsedAt: new Date() })
        .where('user_id = :userId AND revoked_at IS NULL', { userId: user.id })
        .execute();
      await this.audit.record({
        actorUserId: user.id,
        action: 'auth.password.reset',
        entityType: 'user',
        entityId: user.id,
      }, manager);
    });
    return { success: true };
  }

  async updateRole(id: string, role: User['role'], actor: { id: string }) {
    return this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock($1)', [731946120]);
      const repository = manager.getRepository(User);
      const user = await repository.createQueryBuilder('user')
        .setLock('pessimistic_write')
        .where('user.id = :id', { id })
        .getOne();
      if (!user) throw new NotFoundException('User not found');
      if (actor.id === user.id && user.role !== role) throw new ConflictException('You cannot change your own role');
      if (LEADER_ROLES.includes(user.role) && !LEADER_ROLES.includes(role)) {
        const pending = await manager.getRepository(ExpenseApproval).countBy({ leaderId: user.id, decision: 'pending' });
        if (pending > 0) throw new ConflictException('Resolve this leader’s pending expense approvals before changing the role');
      }
      if (user.role === 'administrator' && role !== 'administrator' && user.isActive) {
        const admins = await repository.countBy({ role: 'administrator', isActive: true });
        if (admins <= 1) throw new ConflictException('The last active administrator cannot be demoted');
      }
      if (user.role === role) return this.presentUser(user);
      user.role = role;
      await repository.save(user);
      await this.revokeSessions(manager, user.id);
      await this.audit.record({
        actorUserId: actor.id,
        action: 'user.role.changed',
        entityType: 'user',
        entityId: user.id,
        details: { role },
      }, manager);
      return this.presentUser(user);
    });
  }

  async updateActive(id: string, isActive: boolean, actor: { id: string }) {
    return this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock($1)', [731946120]);
      const repository = manager.getRepository(User);
      const user = await repository.createQueryBuilder('user')
        .setLock('pessimistic_write')
        .where('user.id = :id', { id })
        .getOne();
      if (!user) throw new NotFoundException('User not found');
      if (!isActive && actor.id === user.id) throw new ConflictException('You cannot deactivate your own account');
      if (isActive && !user.isActive && user.mustChangePassword) {
        throw new ConflictException('This account must accept its invitation before it can be activated');
      }
      if (!isActive && user.role === 'administrator' && user.isActive) {
        const admins = await repository.countBy({ role: 'administrator', isActive: true });
        if (admins <= 1) throw new ConflictException('The last active administrator cannot be deactivated');
      }
      if (!isActive && LEADER_ROLES.includes(user.role)) {
        const pending = await manager.getRepository(ExpenseApproval).countBy({ leaderId: user.id, decision: 'pending' });
        if (pending > 0) throw new ConflictException('Resolve this leader’s pending expense approvals before deactivating the account');
      }
      if (user.isActive === isActive) return this.presentUser(user);
      user.isActive = isActive;
      await repository.save(user);
      if (!isActive) await this.revokeSessions(manager, user.id);
      await this.audit.record({
        actorUserId: actor.id,
        action: isActive ? 'user.activated' : 'user.deactivated',
        entityType: 'user',
        entityId: user.id,
      }, manager);
      return this.presentUser(user);
    });
  }

  async setLeaderActive(id: string, isActive: boolean, actor: { id: string }) {
    const user = await this.users.findOneBy({ id });
    if (!user || !['elder', 'deacon', 'ministry_leader'].includes(user.role)) {
      throw new NotFoundException('Leader account not found');
    }
    return this.updateActive(id, isActive, actor);
  }

  private async createToken(userId: string, purpose: AccountTokenPurpose, lifetimeHours: number, manager = this.tokens.manager) {
    const rawToken = randomBytes(32).toString('base64url');
    const token = await manager.getRepository(AccountToken).save(manager.getRepository(AccountToken).create({
      userId,
      purpose,
      tokenHash: this.hash(rawToken),
      expiresAt: new Date(Date.now() + lifetimeHours * 60 * 60 * 1000),
      consumedAt: null,
    }));
    return { rawToken, tokenId: token.id };
  }

  private async sendAccountLink(user: User, token: { rawToken: string; tokenId: string }, purpose: AccountTokenPurpose) {
    const publicUrl = this.config.get<string>('APP_PUBLIC_URL');
    if (!publicUrl) throw new ServiceUnavailableException('APP_PUBLIC_URL is not configured');
    const link = new URL(purpose === 'invitation' ? '/account/setup' : '/password-reset', publicUrl);
    link.searchParams.set('token', token.rawToken);
    const invitation = purpose === 'invitation';
    await this.notifications.sendEmail({
      to: user.email,
      subject: invitation ? 'Your GraceFlow account invitation' : 'Reset your GraceFlow password',
      idempotencyKey: `account-${token.tokenId}`,
      text: invitation
        ? `Hello ${user.fullName},\n\nSet up your GraceFlow account using this single-use link: ${link.toString()}\n\nThe link expires in 72 hours. If you did not expect this invitation, you can ignore this email.`
        : `Hello ${user.fullName},\n\nUse this single-use link to reset your GraceFlow password: ${link.toString()}\n\nThe link expires in one hour. If you did not request this, you can ignore this email.`,
    });
  }

  private async consumeToken(
    rawToken: string,
    purpose: AccountTokenPurpose,
    action: (manager: import('typeorm').EntityManager, user: User) => Promise<void>,
  ) {
    await this.dataSource.transaction(async (manager) => {
      const token = await manager.getRepository(AccountToken).createQueryBuilder('token')
        .addSelect('token.tokenHash')
        .setLock('pessimistic_write')
        .where('token.tokenHash = :hash AND token.purpose = :purpose AND token.consumedAt IS NULL AND token.expiresAt > now()', {
          hash: this.hash(rawToken),
          purpose,
        })
        .getOne();
      if (!token) throw new UnauthorizedException('This account link is invalid or expired');
      const user = await manager.getRepository(User).createQueryBuilder('user')
        .setLock('pessimistic_write')
        .where('user.id = :id', { id: token.userId })
        .getOne();
      if (!user || (purpose === 'invitation' && user.isActive)) throw new UnauthorizedException('This account link is invalid or expired');
      token.consumedAt = new Date();
      await manager.getRepository(AccountToken).save(token);
      await action(manager, user);
    });
  }

  private async revokeSessions(manager: import('typeorm').EntityManager, userId: string) {
    await manager.getRepository(RefreshSession).createQueryBuilder()
      .update()
      .set({ revokedAt: new Date(), lastUsedAt: new Date() })
      .where('user_id = :userId AND revoked_at IS NULL', { userId })
      .execute();
    await manager.getRepository(AccountToken).createQueryBuilder()
      .update()
      .set({ consumedAt: new Date() })
      .where('user_id = :userId AND consumed_at IS NULL', { userId })
      .execute();
  }

  private presentUser(user: User) {
    return { id: user.id, fullName: user.fullName, email: user.email, role: user.role, isActive: user.isActive };
  }

  private hash(value: string) {
    return createHash('sha256').update(value).digest('hex');
  }

  private isUniqueViolation(error: unknown) {
    return error instanceof Error
      && 'driverError' in error
      && !!error.driverError
      && typeof error.driverError === 'object'
      && 'code' in error.driverError
      && error.driverError.code === '23505';
  }
}
