import { BadRequestException, Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AccountToken } from '../database/entities/account-token.entity';
import { RefreshSession } from '../database/entities/refresh-session.entity';
import { User } from '../database/entities/user.entity';
import { LoginDto } from './dto/login.dto';
import { PasswordHasher } from './password-hasher';

type TokenPair = {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: { id: string; email: string; role: User['role']; name: string; mustChangePassword: boolean };
};

type RefreshClaims = { sub: string; sid: string; tokenUse: 'refresh' };

@Injectable()
export class AuthService implements OnModuleInit {
  private accessSecret!: string;
  private refreshSecret!: string;
  private accessTtl!: number;
  private refreshTtl!: number;

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly jwt: JwtService,
    private readonly hasher: PasswordHasher,
    private readonly config: ConfigService,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
  ) {}

  onModuleInit() {
    this.accessSecret = this.requiredSecret('JWT_ACCESS_SECRET');
    this.refreshSecret = this.requiredSecret('JWT_REFRESH_SECRET');
    if (this.accessSecret === this.refreshSecret) throw new Error('JWT access and refresh secrets must be different');
    this.accessTtl = this.requiredTtl('ACCESS_TOKEN_TTL_SECONDS', 900);
    this.refreshTtl = this.requiredTtl('REFRESH_TOKEN_TTL_SECONDS', 2_592_000);
  }

  async login(dto: LoginDto): Promise<TokenPair> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.users.createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();
    const encodedHash = user?.passwordHash ?? this.dummyHash();
    const passwordMatches = await this.hasher.verify(dto.password, encodedHash);
    if (!user || !passwordMatches || !user.isActive) throw new UnauthorizedException('Invalid email or password');
    return this.dataSource.transaction(async (manager) => {
      const tokens = await this.issueTokens(user, manager);
      await this.audit.record({ actorUserId: user.id, action: 'auth.login.succeeded', entityType: 'user', entityId: user.id }, manager);
      return tokens;
    });
  }

  async refresh(rawToken: string): Promise<TokenPair> {
    let claims: RefreshClaims;
    try {
      claims = await this.jwt.verifyAsync<RefreshClaims>(rawToken, {
        secret: this.refreshSecret,
        algorithms: ['HS256'],
        issuer: 'graceflow-api',
        audience: 'graceflow-client',
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
    if (claims.tokenUse !== 'refresh' || !claims.sub || !claims.sid) throw new UnauthorizedException('Invalid refresh token');

    const tokenHash = this.hashToken(rawToken);
    try {
      return await this.dataSource.transaction(async (manager) => {
        const session = await manager.getRepository(RefreshSession).createQueryBuilder('session')
          .addSelect('session.refreshTokenHash')
          .setLock('pessimistic_write')
          .where('session.id = :sessionId', { sessionId: claims.sid })
          .andWhere('session.userId = :userId', { userId: claims.sub })
          .getOne();
        if (!session || session.revokedAt || session.expiresAt <= new Date() || !this.hashMatches(session.refreshTokenHash, tokenHash)) {
          throw new UnauthorizedException('Invalid or expired refresh token');
        }

        const user = await manager.getRepository(User).findOneBy({ id: claims.sub, isActive: true });
        if (!user) throw new UnauthorizedException('Invalid or expired refresh token');
        session.revokedAt = new Date();
        session.lastUsedAt = new Date();
        await manager.getRepository(RefreshSession).save(session);
        const tokens = await this.issueTokens(user, manager);
        await this.audit.record({ actorUserId: user.id, action: 'auth.refresh.rotated', entityType: 'user', entityId: user.id }, manager);
        return tokens;
      });
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  async logout(userId: string, sessionId: string): Promise<{ success: true }> {
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(RefreshSession).createQueryBuilder()
        .update()
        .set({ revokedAt: new Date(), lastUsedAt: new Date() })
        .where('id = :sessionId AND user_id = :userId AND revoked_at IS NULL', { sessionId, userId })
        .execute();
      await this.audit.record({ actorUserId: userId, action: 'auth.logout', entityType: 'user', entityId: userId }, manager);
    });
    return { success: true };
  }

  private async issueTokens(user: User, manager: EntityManager): Promise<TokenPair> {
    const sessionId = randomUUID();
    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync({ sub: user.id, sid: sessionId, tokenUse: 'access' }, { secret: this.accessSecret, expiresIn: this.accessTtl, algorithm: 'HS256', issuer: 'graceflow-api', audience: 'graceflow-client' }),
      this.jwt.signAsync({ sub: user.id, sid: sessionId, tokenUse: 'refresh' }, { secret: this.refreshSecret, expiresIn: this.refreshTtl, algorithm: 'HS256', issuer: 'graceflow-api', audience: 'graceflow-client' }),
    ]);
    const expiresAt = new Date(Date.now() + this.refreshTtl * 1000);
    await manager.getRepository(RefreshSession).save(manager.getRepository(RefreshSession).create({
      id: sessionId,
      userId: user.id,
      refreshTokenHash: this.hashToken(refreshToken),
      expiresAt,
      revokedAt: null,
      lastUsedAt: null,
    }));
    return {
      accessToken,
      refreshToken,
      expiresIn: this.accessTtl,
      user: { id: user.id, email: user.email, role: user.role, name: user.fullName, mustChangePassword: user.mustChangePassword },
    };
  }

  async changePassword(
    actor: { id: string; sessionId: string },
    currentPassword: string,
    newPassword: string,
  ): Promise<{ success: true }> {
    if (currentPassword === newPassword) throw new BadRequestException('Choose a password different from your initial password');
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(User);
      const user = await repository.createQueryBuilder('user')
        .addSelect('user.passwordHash')
        .setLock('pessimistic_write')
        .where('user.id = :id AND user.isActive = :active', { id: actor.id, active: true })
        .getOne();
      if (!user || !await this.hasher.verify(currentPassword, user.passwordHash)) {
        throw new UnauthorizedException('Current password is incorrect');
      }
      user.passwordHash = await this.hasher.hash(newPassword);
      user.mustChangePassword = false;
      await repository.save(user);
      await manager.getRepository(AccountToken).createQueryBuilder()
        .update()
        .set({ consumedAt: new Date() })
        .where('user_id = :userId AND consumed_at IS NULL', { userId: user.id })
        .execute();
      await manager.getRepository(RefreshSession).createQueryBuilder()
        .update()
        .set({ revokedAt: new Date(), lastUsedAt: new Date() })
        .where('user_id = :userId AND id != :sessionId AND revoked_at IS NULL', { userId: user.id, sessionId: actor.sessionId })
        .execute();
      await this.audit.record({
        actorUserId: user.id,
        action: 'auth.password.changed',
        entityType: 'user',
        entityId: user.id,
      }, manager);
      return { success: true };
    });
  }

  private requiredSecret(name: string): string {
    const secret = this.config.get<string>(name);
    if (!secret || secret.length < 32 || /^(change|replace|example|secret)/i.test(secret)) {
      throw new Error(`${name} must be a unique random secret of at least 32 characters`);
    }
    return secret;
  }

  private requiredTtl(name: string, defaultValue: number): number {
    const value = Number(this.config.get<string>(name) ?? defaultValue);
    if (!Number.isSafeInteger(value) || value < 60) throw new Error(`${name} must be an integer of at least 60 seconds`);
    return value;
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private hashMatches(storedHex: string, candidateHex: string): boolean {
    const stored = Buffer.from(storedHex, 'hex');
    const candidate = Buffer.from(candidateHex, 'hex');
    return stored.length === candidate.length && timingSafeEqual(stored, candidate);
  }

  private dummyHash(): string {
    return `scrypt$32768$8$1$${Buffer.alloc(16).toString('base64')}$${Buffer.alloc(64).toString('base64')}`;
  }
}