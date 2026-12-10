import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { InventoryAudit } from '../database/entities/inventory-audit.entity';
import { InventoryDisposalRequest } from '../database/entities/inventory-disposal-request.entity';
import { InventoryItem } from '../database/entities/inventory-item.entity';
import { User } from '../database/entities/user.entity';
import { InventoryController } from './inventory.controller';
import { InventoryService } from './inventory.service';

@Module({
  imports: [TypeOrmModule.forFeature([InventoryItem, InventoryAudit, InventoryDisposalRequest, User]), AuthModule, AuditModule],
  controllers: [InventoryController],
  providers: [InventoryService],
})
export class InventoryModule {}
