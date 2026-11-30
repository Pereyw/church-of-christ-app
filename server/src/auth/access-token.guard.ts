import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { Repository } from 'typeorm';
import { RefreshSession } from '../database/entities/refresh-session.entity';
import { AuthenticatedUser } from './auth.types';

type AccessClaims = { sub: string; sid: string; tokenUse: 'access' };

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @InjectRepository(RefreshSession) private readonly sessions: Repository<RefreshSession>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ headers: { authorization?: string }; path: string; method: string; user?: AuthenticatedUser }>();
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException();

    try {
      const claims = await this.jwt.verifyAsync<AccessClaims>(token, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        algorithms: ['HS256'],
        issuer: 'graceflow-api',
        audience: 'graceflow-client',
      });
      if (claims.tokenUse !== 'access' || !claims.sub || !claims.sid) throw new UnauthorizedException();

      const session = await this.sessions.createQueryBuilder('session')
        .leftJoinAndSelect('session.user', 'user')
        .where('session.id = :sessionId', { sessionId: claims.sid })
        .andWhere('session.userId = :userId', { userId: claims.sub })
        .getOne();
      if (!session || session.revokedAt || session.expiresAt <= new Date() || !session.user.isActive) {
        throw new UnauthorizedException();
      }

      const passwordChangeAllowed = request.path.endsWith('/auth/password') && request.method === 'PATCH';
      const logoutAllowed = request.path.endsWith('/auth/logout') && request.method === 'POST';
      if (session.user.mustChangePassword && !passwordChangeAllowed && !logoutAllowed) {
        throw new UnauthorizedException('Change your initial password before continuing');
      }
      request.user = {
        id: session.user.id,
        email: session.user.email,
        role: session.user.role,
        name: session.user.fullName,
        mustChangePassword: session.user.mustChangePassword,
        sessionId: session.id,
      };
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}