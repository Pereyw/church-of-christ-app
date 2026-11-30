import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AuthModule } from '../auth/auth.module';
import { RolesGuard } from '../auth/roles.guard';
import { MemberChannelConsent } from '../database/entities/member-channel-consent.entity';
import { Household } from '../database/entities/household.entity';
import { Member } from '../database/entities/member.entity';
import { RefreshSession } from '../database/entities/refresh-session.entity';
import { SecurityModule } from '../security/security.module';
import { MembersController } from './members.controller';
import { HouseholdsController } from './households.controller';
import { MembersService } from './members.service';

@Module({
  imports: [
    JwtModule.register({}),
    TypeOrmModule.forFeature([Member, Household, MemberChannelConsent, RefreshSession]),
    AuthModule,
    AuditModule,
    SecurityModule,
  ],
  controllers: [MembersController, HouseholdsController],
  providers: [MembersService, AccessTokenGuard, RolesGuard],
})
export class MembersModule {}