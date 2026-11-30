import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateHouseholdDto } from './dto/create-household.dto';
import { UpdateHouseholdDto } from './dto/update-household.dto';
import { MembersService } from './members.service';

@Controller('households')
@UseGuards(AccessTokenGuard, RolesGuard)
export class HouseholdsController {
  constructor(private readonly members: MembersService) {}

  @Get()
  @Roles('administrator', 'elder')
  list() {
    return this.members.listHouseholds();
  }

  @Post()
  @Roles('administrator')
  create(@Body() dto: CreateHouseholdDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.members.createHousehold(dto.name, actor);
  }

  @Patch(':id')
  @Roles('administrator')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHouseholdDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.members.updateHousehold(id, dto.name, actor);
  }

  @Delete(':id')
  @Roles('administrator')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.members.removeHousehold(id, actor);
  }
}
