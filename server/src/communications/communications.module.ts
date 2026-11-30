import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AuthModule } from '../auth/auth.module';
import { RolesGuard } from '../auth/roles.guard';
import { AuditModule } from '../audit/audit.module';
import { Broadcast } from '../database/entities/broadcast.entity';
import { BroadcastRecipient } from '../database/entities/broadcast-recipient.entity';
import { MemberChannelConsent } from '../database/entities/member-channel-consent.entity';
import { Member } from '../database/entities/member.entity';
import { SecurityModule } from '../security/security.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CommunicationsController } from './communications.controller';
import { CommunicationsService } from './communications.service';

@Module({
  imports: [TypeOrmModule.forFeature([Broadcast, BroadcastRecipient, Member, MemberChannelConsent]), AuthModule, AuditModule, SecurityModule, NotificationsModule],
  controllers: [CommunicationsController],
  providers: [CommunicationsService, AccessTokenGuard, RolesGuard],
})
export class CommunicationsModule {}
