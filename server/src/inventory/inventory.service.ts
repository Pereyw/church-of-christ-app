import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuthenticatedUser } from '../auth/auth.types';
import { AuditService } from '../audit/audit.service';
import { InventoryAudit } from '../database/entities/inventory-audit.entity';
import { InventoryDisposalRequest } from '../database/entities/inventory-disposal-request.entity';
import { InventoryItem } from '../database/entities/inventory-item.entity';
import { User } from '../database/entities/user.entity';
import { CompleteInventoryAuditDto } from './dto/complete-inventory-audit.dto';
import { CreateInventoryAuditDto } from './dto/create-inventory-audit.dto';
import { CreateInventoryDisposalRequestDto } from './dto/create-inventory-disposal-request.dto';
import { CreateInventoryItemDto } from './dto/create-inventory-item.dto';
import { DecideInventoryDisposalDto } from './dto/decide-inventory-disposal.dto';
import { UpdateInventoryItemDto } from './dto/update-inventory-item.dto';

const AUDITOR_ROLES = ['administrator', 'elder', 'deacon', 'ministry_leader'];

@Injectable()
export class InventoryService {
  constructor(
    @InjectRepository(InventoryItem) private readonly items: Repository<InventoryItem>,
    @InjectRepository(InventoryAudit) private readonly audits: Repository<InventoryAudit>,
    @InjectRepository(InventoryDisposalRequest) private readonly disposals: Repository<InventoryDisposalRequest>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly auditLog: AuditService,
  ) {}

  async listItems() {
    const items = await this.items.find({ order: { kind: 'ASC', name: 'ASC' }, take: 1000 });
    return items.map((item) => this.presentItem(item));
  }

  async createItem(dto: CreateInventoryItemDto, actor: AuthenticatedUser) {
    this.validateQuantity(dto.kind, dto.quantity);
    return this.items.manager.transaction(async (manager) => {
      const repository = manager.getRepository(InventoryItem);
      const assetTag = dto.assetTag?.trim() || null;
      if (assetTag && await repository.findOneBy({ assetTag })) {
        throw new ConflictException('An inventory record already uses that asset tag');
      }
      const item = await repository.save(repository.create({
        kind: dto.kind,
        name: dto.name.trim(),
        category: dto.category.trim(),
        description: dto.description?.trim() ?? '',
        assetTag,
        quantity: dto.quantity,
        unit: dto.unit.trim(),
        condition: dto.condition,
        location: dto.location?.trim() ?? '',
        custodian: dto.custodian?.trim() ?? '',
        unitValue: dto.unitValue === undefined ? null : dto.unitValue.toFixed(2),
        acquiredAt: dto.acquiredAt ?? null,
        status: 'active',
        createdById: actor.id,
        updatedById: actor.id,
      }));
      await this.auditLog.record({
        actorUserId: actor.id,
        action: 'inventory.item.created',
        entityType: 'inventory_item',
        entityId: item.id,
        details: { kind: item.kind, name: item.name, quantity: item.quantity },
      }, manager);
      return this.presentItem(item);
    });
  }

  async updateItem(id: string, dto: UpdateInventoryItemDto, actor: AuthenticatedUser) {
    return this.items.manager.transaction(async (manager) => {
      const repository = manager.getRepository(InventoryItem);
      const item = await repository.createQueryBuilder('item')
        .setLock('pessimistic_write')
        .where('item.id = :id', { id })
        .getOne();
      if (!item) throw new NotFoundException('Inventory record not found');
      const quantity = dto.quantity ?? item.quantity;
      this.validateQuantity(item.kind, quantity);
      if (dto.assetTag !== undefined) {
        const assetTag = dto.assetTag.trim() || null;
        if (assetTag && await repository.findOneBy({ assetTag }).then((record) => record && record.id !== item.id)) {
          throw new ConflictException('An inventory record already uses that asset tag');
        }
        item.assetTag = assetTag;
      }
      if (dto.name !== undefined) item.name = dto.name.trim();
      if (dto.category !== undefined) item.category = dto.category.trim();
      if (dto.description !== undefined) item.description = dto.description.trim();
      if (dto.quantity !== undefined) item.quantity = dto.quantity;
      if (dto.unit !== undefined) item.unit = dto.unit.trim();
      if (dto.condition !== undefined) item.condition = dto.condition;
      if (dto.location !== undefined) item.location = dto.location.trim();
      if (dto.custodian !== undefined) item.custodian = dto.custodian.trim();
      if (dto.unitValue !== undefined) item.unitValue = dto.unitValue === null ? null : dto.unitValue.toFixed(2);
      if (dto.acquiredAt !== undefined) item.acquiredAt = dto.acquiredAt;
      item.updatedById = actor.id;
      await repository.save(item);
      await this.auditLog.record({
        actorUserId: actor.id,
        action: 'inventory.item.updated',
        entityType: 'inventory_item',
        entityId: item.id,
        details: { kind: item.kind, quantity: item.quantity, condition: item.condition, location: item.location },
      }, manager);
      return this.presentItem(item);
    });
  }

  async listAudits() {
    const records = await this.audits.find({
      relations: { item: true, assignedTo: true, createdBy: true },
      order: { createdAt: 'DESC' },
      take: 500,
    });
    return records.map((record) => this.presentAudit(record));
  }

  async createAudit(dto: CreateInventoryAuditDto, actor: AuthenticatedUser) {
    return this.audits.manager.transaction(async (manager) => {
      const item = await manager.getRepository(InventoryItem).findOneBy({ id: dto.itemId });
      if (!item) throw new NotFoundException('Inventory record not found');
      if (item.status !== 'active') throw new ConflictException('Retired assets cannot be audited');
      const assignee = await manager.getRepository(User).findOneBy({ id: dto.assignedToId, isActive: true });
      if (!assignee || !AUDITOR_ROLES.includes(assignee.role)) {
        throw new BadRequestException('Choose an active church staff member to complete this audit');
      }
      const repository = manager.getRepository(InventoryAudit);
      const record = await repository.save(repository.create({
        itemId: item.id,
        item,
        assignedToId: assignee.id,
        assignedTo: assignee,
        createdById: actor.id,
        expectedQuantity: item.quantity,
        expectedCondition: item.condition,
        expectedLocation: item.location,
        actualQuantity: null,
        actualCondition: null,
        actualLocation: null,
        status: 'open',
        dueDate: dto.dueDate,
        notes: '',
        completedAt: null,
      }));
      await this.auditLog.record({
        actorUserId: actor.id,
        action: 'inventory.audit.created',
        entityType: 'inventory_audit',
        entityId: record.id,
        details: { itemId: item.id, assignedToId: assignee.id, dueDate: record.dueDate },
      }, manager);
      return this.presentAudit(record);
    });
  }

  async completeAudit(id: string, dto: CompleteInventoryAuditDto, actor: AuthenticatedUser) {
    return this.audits.manager.transaction(async (manager) => {
      const repository = manager.getRepository(InventoryAudit);
      const record = await repository.createQueryBuilder('audit')
        .leftJoinAndSelect('audit.item', 'item')
        .leftJoinAndSelect('audit.assignedTo', 'assignedTo')
        .setLock('pessimistic_write', undefined, ['audit'])
        .where('audit.id = :id', { id })
        .getOne();
      if (!record) throw new NotFoundException('Inventory audit task not found');
      if (record.status !== 'open') throw new ConflictException('This inventory audit has already been completed');
      if (actor.role !== 'administrator' && record.assignedToId !== actor.id) {
        throw new BadRequestException('Only the assigned auditor or an administrator can complete this task');
      }
      if (record.item.kind === 'asset' && dto.actualQuantity > 1) {
        throw new BadRequestException('An individual asset audit count cannot exceed one');
      }
      if (record.item.kind === 'asset' && dto.actualQuantity > 0 && !dto.actualCondition) {
        throw new BadRequestException('Record the asset condition when the asset is present');
      }
      record.actualQuantity = dto.actualQuantity;
      record.actualCondition = dto.actualCondition ?? null;
      record.actualLocation = dto.actualLocation?.trim() ?? '';
      record.notes = dto.notes?.trim() ?? '';
      record.status = 'completed';
      record.completedAt = new Date();
      await repository.save(record);
      const discrepancy = this.hasDiscrepancy(record);
      await this.auditLog.record({
        actorUserId: actor.id,
        action: 'inventory.audit.completed',
        entityType: 'inventory_audit',
        entityId: record.id,
        details: {
          itemId: record.itemId,
          expectedQuantity: record.expectedQuantity,
          actualQuantity: record.actualQuantity,
          discrepancy,
        },
      }, manager);
      return this.presentAudit(record);
    });
  }

  async listDisposals() {
    const requests = await this.disposals.find({
      relations: { item: true, requestedBy: true, decidedBy: true },
      order: { createdAt: 'DESC' },
      take: 500,
    });
    return requests.map((request) => this.presentDisposal(request));
  }

  async requestDisposal(id: string, dto: CreateInventoryDisposalRequestDto, actor: AuthenticatedUser) {
    return this.disposals.manager.transaction(async (manager) => {
      const itemRepository = manager.getRepository(InventoryItem);
      const item = await itemRepository.createQueryBuilder('item')
        .setLock('pessimistic_write')
        .where('item.id = :id', { id })
        .getOne();
      if (!item) throw new NotFoundException('Inventory record not found');
      if (item.kind !== 'asset') throw new BadRequestException('Consumable supplies are managed by stock adjustment, not asset write-off');
      if (item.status !== 'active') throw new ConflictException('This asset has already been retired');
      const requestRepository = manager.getRepository(InventoryDisposalRequest);
      const pendingRequest = await requestRepository.findOneBy({ itemId: item.id, status: 'pending' });
      if (pendingRequest) throw new ConflictException('An elder decision is already pending for this asset');
      const request = await requestRepository.save(requestRepository.create({
        itemId: item.id,
        reason: dto.reason.trim(),
        status: 'pending',
        requestedById: actor.id,
        decidedById: null,
        decidedBy: null,
        decisionComment: '',
        decidedAt: null,
      }));
      await this.auditLog.record({
        actorUserId: actor.id,
        action: 'inventory.disposal.requested',
        entityType: 'inventory_disposal_request',
        entityId: request.id,
        details: { itemId: item.id, reason: request.reason },
      }, manager);
      return { ...this.presentDisposal(request), itemName: item.name, assetTag: item.assetTag, requestedByName: actor.name };
    });
  }

  async decideDisposal(id: string, dto: DecideInventoryDisposalDto, actor: AuthenticatedUser) {
    if (actor.role !== 'elder') throw new BadRequestException('Only an elder can approve or reject an asset write-off');
    if (dto.decision === 'rejected' && !dto.comment?.trim()) {
      throw new BadRequestException('Add a reason when rejecting an asset write-off');
    }
    return this.disposals.manager.transaction(async (manager) => {
      const repository = manager.getRepository(InventoryDisposalRequest);
      const request = await repository.createQueryBuilder('request')
        .leftJoinAndSelect('request.item', 'item')
        .leftJoinAndSelect('request.requestedBy', 'requestedBy')
        .setLock('pessimistic_write', undefined, ['request'])
        .where('request.id = :id', { id })
        .getOne();
      if (!request) throw new NotFoundException('Asset write-off request not found');
      if (request.status !== 'pending') throw new ConflictException('This asset write-off has already been decided');
      request.status = dto.decision;
      request.decidedById = actor.id;
      request.decisionComment = dto.comment?.trim() ?? '';
      request.decidedAt = new Date();
      await repository.save(request);
      if (dto.decision === 'approved') {
        request.item.status = 'retired';
        request.item.updatedById = actor.id;
        await manager.getRepository(InventoryItem).save(request.item);
      }
      await this.auditLog.record({
        actorUserId: actor.id,
        action: `inventory.disposal.${dto.decision}`,
        entityType: 'inventory_disposal_request',
        entityId: request.id,
        details: { itemId: request.itemId, comment: request.decisionComment },
      }, manager);
      if (dto.decision === 'approved') {
        await this.auditLog.record({
          actorUserId: actor.id,
          action: 'inventory.item.retired',
          entityType: 'inventory_item',
          entityId: request.itemId,
          details: { disposalRequestId: request.id },
        }, manager);
      }
      return { ...this.presentDisposal(request), decidedByName: actor.name };
    });
  }

  private validateQuantity(kind: 'asset' | 'supply', quantity: number) {
    if (kind === 'asset' && quantity !== 1) {
      throw new BadRequestException('Each asset record represents one physical asset');
    }
  }

  private hasDiscrepancy(record: InventoryAudit) {
    return record.actualQuantity !== record.expectedQuantity
      || (record.actualCondition !== null && record.actualCondition !== record.expectedCondition)
      || record.actualLocation !== record.expectedLocation;
  }

  private presentItem(item: InventoryItem) {
    return {
      id: item.id,
      kind: item.kind,
      name: item.name,
      category: item.category,
      description: item.description,
      assetTag: item.assetTag,
      quantity: item.quantity,
      unit: item.unit,
      condition: item.condition,
      location: item.location,
      custodian: item.custodian,
      unitValue: item.unitValue === null ? null : Number(item.unitValue),
      acquiredAt: item.acquiredAt,
      status: item.status,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }

  private presentAudit(record: InventoryAudit) {
    return {
      id: record.id,
      itemId: record.itemId,
      itemName: record.item?.name ?? '',
      kind: record.item?.kind ?? 'asset',
      assetTag: record.item?.assetTag ?? null,
      assignedToId: record.assignedToId,
      assignedToName: record.assignedTo?.fullName ?? '',
      expectedQuantity: record.expectedQuantity,
      expectedCondition: record.expectedCondition,
      expectedLocation: record.expectedLocation,
      actualQuantity: record.actualQuantity,
      actualCondition: record.actualCondition,
      actualLocation: record.actualLocation,
      status: record.status,
      dueDate: record.dueDate,
      notes: record.notes,
      discrepancy: record.status === 'completed' && this.hasDiscrepancy(record),
      completedAt: record.completedAt,
      createdAt: record.createdAt,
    };
  }

  private presentDisposal(request: InventoryDisposalRequest) {
    return {
      id: request.id,
      itemId: request.itemId,
      itemName: request.item?.name ?? '',
      assetTag: request.item?.assetTag ?? null,
      reason: request.reason,
      status: request.status,
      requestedByName: request.requestedBy?.fullName ?? '',
      decidedByName: request.decidedBy?.fullName ?? '',
      decisionComment: request.decisionComment,
      createdAt: request.createdAt,
      decidedAt: request.decidedAt,
    };
  }
}
