import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AccessTokenGuard } from './access-token.guard';
import { AccountService } from './account.service';
import { AuthenticatedUser } from './auth.types';
import { CurrentUser } from './current-user.decorator';
import { Roles } from './roles.decorator';
import { RolesGuard } from './roles.guard';
import { InviteUserDto } from './dto/invite-user.dto';
import { UpdateUserActiveDto } from './dto/update-user-active.dto';
import { UpdateUserRoleDto } from './dto/update-user-role.dto';

@Controller('users')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles('administrator')
export class UsersController {
  constructor(private readonly accounts: AccountService) {}

  @Get()
  list() {
    return this.accounts.listUsers();
  }

  @Post('invitations')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  invite(@Body() dto: InviteUserDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.accounts.invite(dto, actor);
  }

  @Post(':id/invitation')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 3_600_000 } })
  resend(@Param('id', ParseUUIDPipe) id: string) {
    return this.accounts.resendInvitation(id);
  }

  @Patch(':id/role')
  updateRole(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserRoleDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.accounts.updateRole(id, dto.role, actor);
  }

  @Patch(':id/active')
  updateActive(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserActiveDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.accounts.updateActive(id, dto.isActive, actor);
  }
}
