import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateBroadcastDto } from './dto/create-broadcast.dto';
import { CommunicationsService } from './communications.service';

@Controller('communications/broadcasts')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles('administrator', 'elder')
export class CommunicationsController {
  constructor(private readonly communications: CommunicationsService) {}

  @Get()
  list() {
    return this.communications.list();
  }

  @Post()
  create(@Body() dto: CreateBroadcastDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.communications.create(dto, actor);
  }

  @Patch(':id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.communications.cancel(id, actor);
  }

  @Patch(':id/retry')
  retry(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.communications.retry(id, actor);
  }
}
