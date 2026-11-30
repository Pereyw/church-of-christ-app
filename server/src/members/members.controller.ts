import { BadRequestException, Body, Controller, DefaultValuePipe, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateMemberDto } from './dto/create-member.dto';
import { RecordConsentDto } from './dto/record-consent.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import { MembersService } from './members.service';

@Controller('members')
@UseGuards(AccessTokenGuard, RolesGuard)
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get()
  @Roles('administrator', 'elder')
  list(@Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number, @Query('offset', new DefaultValuePipe(0), ParseIntPipe) offset: number) {
    return this.members.list(limit, offset);
  }

  @Get(':id/consents')
  @Roles('administrator', 'elder')
  consentHistory(@Param('id', ParseUUIDPipe) id: string) {
    return this.members.consentHistory(id);
  }

  @Get(':id')
  @Roles('administrator', 'elder')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.members.get(id);
  }

  @Post()
  @Roles('administrator')
  create(@Body() dto: CreateMemberDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.members.create(dto, actor);
  }

  @Patch(':id')
  @Roles('administrator')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateMemberDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.members.update(id, dto, actor);
  }

  @Post(':id/consents/:channel')
  @Roles('administrator')
  recordConsent(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('channel') channel: 'whatsapp' | 'sms' | 'email',
    @Body() dto: RecordConsentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    if (!['whatsapp', 'sms', 'email'].includes(channel)) throw new BadRequestException('Unsupported communication channel');
    return this.members.recordConsent(id, channel, dto, actor);
  }
}