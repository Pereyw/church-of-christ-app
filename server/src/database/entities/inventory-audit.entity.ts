import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { User } from './user.entity';
import { InventoryCondition, InventoryItem } from './inventory-item.entity';

export type InventoryAuditStatus = 'open' | 'completed';

@Entity({ name: 'inventory_audits' })
@Index('ix_inventory_audits_status_due_date', ['status', 'dueDate'])
@Index('ix_inventory_audits_assignee_status', ['assignedToId', 'status'])
export class InventoryAudit {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'item_id', type: 'uuid' })
  itemId!: string;

  @ManyToOne(() => InventoryItem, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'item_id' })
  item!: InventoryItem;

  @Column({ name: 'assigned_to_id', type: 'uuid' })
  assignedToId!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'assigned_to_id' })
  assignedTo!: User;

  @Column({ name: 'created_by_id', type: 'uuid' })
  createdById!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy!: User;

  @Column({ name: 'expected_quantity', type: 'integer' })
  expectedQuantity!: number;

  @Column({ name: 'expected_condition', type: 'enum', enum: ['good', 'fair', 'poor', 'damaged'], enumName: 'inventory_condition_enum' })
  expectedCondition!: InventoryCondition;

  @Column({ name: 'expected_location', type: 'varchar', length: 200 })
  expectedLocation!: string;

  @Column({ name: 'actual_quantity', type: 'integer', nullable: true })
  actualQuantity!: number | null;

  @Column({ name: 'actual_condition', type: 'enum', enum: ['good', 'fair', 'poor', 'damaged'], enumName: 'inventory_condition_enum', nullable: true })
  actualCondition!: InventoryCondition | null;

  @Column({ name: 'actual_location', type: 'varchar', length: 200, nullable: true })
  actualLocation!: string | null;

  @Column({ type: 'enum', enum: ['open', 'completed'], enumName: 'inventory_audit_status_enum', default: 'open' })
  status!: InventoryAuditStatus;

  @Column({ name: 'due_date', type: 'date' })
  dueDate!: string;

  @Column({ type: 'varchar', length: 2000, default: '' })
  notes!: string;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
