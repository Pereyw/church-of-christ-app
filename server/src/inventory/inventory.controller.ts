import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CompleteInventoryAuditDto } from './dto/complete-inventory-audit.dto';
import { CreateInventoryAuditDto } from './dto/create-inventory-audit.dto';
import { CreateInventoryDisposalRequestDto } from './dto/create-inventory-disposal-request.dto';
import { CreateInventoryItemDto } from './dto/create-inventory-item.dto';
import { DecideInventoryDisposalDto } from './dto/decide-inventory-disposal.dto';
import { UpdateInventoryItemDto } from './dto/update-inventory-item.dto';
import { InventoryService } from './inventory.service';

const STAFF_ROLES = ['administrator', 'elder', 'deacon', 'ministry_leader'] as const;

@Controller('inventory')
@UseGuards(AccessTokenGuard, RolesGuard)
@Roles(...STAFF_ROLES)
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get('items')
  listItems() {
    return this.inventory.listItems();
  }

  @Post('items')
  @Roles('administrator')
  createItem(@Body() dto: CreateInventoryItemDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.inventory.createItem(dto, actor);
  }

  @Patch('items/:id')
  @Roles('administrator')
  updateItem(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInventoryItemDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.inventory.updateItem(id, dto, actor);
  }

  @Get('audits')
  listAudits() {
    return this.inventory.listAudits();
  }

  @Post('audits')
  @Roles('administrator')
  createAudit(@Body() dto: CreateInventoryAuditDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.inventory.createAudit(dto, actor);
  }

  @Patch('audits/:id/complete')
  completeAudit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteInventoryAuditDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.inventory.completeAudit(id, dto, actor);
  }

  @Get('disposal-requests')
  listDisposals() {
    return this.inventory.listDisposals();
  }

  @Post('items/:id/disposal-requests')
  @Roles('administrator')
  requestDisposal(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateInventoryDisposalRequestDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.inventory.requestDisposal(id, dto, actor);
  }

  @Patch('disposal-requests/:id/decision')
  @Roles('elder')
  decideDisposal(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideInventoryDisposalDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.inventory.decideDisposal(id, dto, actor);
  }
}
