import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { AccountToken } from '../database/entities/account-token.entity';
import { ExpenseApproval } from '../database/entities/expense-approval.entity';
import { RefreshSession } from '../database/entities/refresh-session.entity';
import { User } from '../database/entities/user.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { AccountService } from './account.service';
import { AccessTokenGuard } from './access-token.guard';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { PasswordHasher } from './password-hasher';
import { RolesGuard } from './roles.guard';
import { UsersController } from './users.controller';

@Module({
  imports: [
    JwtModule.register({}),
    ThrottlerModule.forRoot([{ limit: 20, ttl: 60_000 }]),
    TypeOrmModule.forFeature([User, RefreshSession, AccountToken, ExpenseApproval]),
    AuditModule,
    NotificationsModule,
  ],
  controllers: [AuthController, UsersController],
  providers: [AuthService, AccountService, PasswordHasher, AccessTokenGuard, RolesGuard],
  exports: [AccessTokenGuard, RolesGuard, PasswordHasher, JwtModule, TypeOrmModule, AccountService],
})
export class AuthModule {}