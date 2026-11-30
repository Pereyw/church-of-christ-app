import { Body, Controller, Patch, Post, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AccountService } from './account.service';
import { AuthenticatedUser } from './auth.types';
import { AccessTokenGuard } from './access-token.guard';
import { CurrentUser } from './current-user.decorator';
import { AuthService } from './auth.service';
import { ConsumeAccountTokenDto } from './dto/consume-account-token.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { RequestPasswordResetDto } from './dto/request-password-reset.dto';
import { RolesGuard } from './roles.guard';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly accounts: AccountService,
    private readonly config: ConfigService,
  ) {}

  @Post('login')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async login(@Body() dto: LoginDto, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const tokens = await this.auth.login(dto);
    return this.respondWithTokens(tokens, request, response);
  }

  @Post('refresh')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async refresh(@Body() dto: RefreshDto, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    const nativeClient = request.header('x-client') === 'native';
    const refreshToken = nativeClient ? dto.refreshToken : request.cookies?.graceflow_refresh;
    if (!refreshToken) throw new UnauthorizedException('Refresh token is required');
    const tokens = await this.auth.refresh(refreshToken);
    return this.respondWithTokens(tokens, request, response);
  }

  @Post('password-recovery')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 3, ttl: 600_000 } })
  requestPasswordRecovery(@Body() dto: RequestPasswordResetDto) {
    return this.accounts.requestPasswordReset(dto.email);
  }

  @Post('password-recovery/complete')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  completePasswordRecovery(@Body() dto: ConsumeAccountTokenDto) {
    return this.accounts.resetPassword(dto.token, dto.password);
  }

  @Post('invitations/accept')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  acceptInvitation(@Body() dto: ConsumeAccountTokenDto) {
    return this.accounts.acceptInvitation(dto.token, dto.password);
  }

  @Post('logout')
  @UseGuards(AccessTokenGuard, RolesGuard)
  async logout(@CurrentUser() user: AuthenticatedUser, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    response.clearCookie('graceflow_refresh', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/api/auth' });
    await this.auth.logout(user.id, user.sessionId);
    return { success: true, client: request.header('x-client') === 'native' ? 'native' : 'web' };
  }

  @Patch('password')
  @UseGuards(AccessTokenGuard, RolesGuard, ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  changePassword(@CurrentUser() user: AuthenticatedUser, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(user, dto.currentPassword, dto.newPassword);
  }

  private respondWithTokens(
    tokens: Awaited<ReturnType<AuthService['login']>>,
    request: Request,
    response: Response,
  ) {
    if (request.header('x-client') === 'native') return tokens;
    const refreshTtl = Number(this.config.get<string>('REFRESH_TOKEN_TTL_SECONDS') ?? 2_592_000);
    response.cookie('graceflow_refresh', tokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/api/auth',
      maxAge: refreshTtl * 1000,
    });
    return { accessToken: tokens.accessToken, expiresIn: tokens.expiresIn, user: tokens.user };
  }
}