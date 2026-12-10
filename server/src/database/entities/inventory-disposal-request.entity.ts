import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { InventoryItem } from './inventory-item.entity';
import { User } from './user.entity';

export type InventoryDisposalStatus = 'pending' | 'approved' | 'rejected';

@Entity({ name: 'inventory_disposal_requests' })
@Index('ix_inventory_disposal_requests_status_created', ['status', 'createdAt'])
export class InventoryDisposalRequest {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'item_id', type: 'uuid' })
  itemId!: string;

  @ManyToOne(() => InventoryItem, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'item_id' })
  item!: InventoryItem;

  @Column({ type: 'varchar', length: 1000 })
  reason!: string;

  @Column({ type: 'enum', enum: ['pending', 'approved', 'rejected'], enumName: 'inventory_disposal_status_enum', default: 'pending' })
  status!: InventoryDisposalStatus;

  @Column({ name: 'requested_by_id', type: 'uuid' })
  requestedById!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'requested_by_id' })
  requestedBy!: User;

  @Column({ name: 'decided_by_id', type: 'uuid', nullable: true })
  decidedById!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'decided_by_id' })
  decidedBy!: User | null;

  @Column({ name: 'decision_comment', type: 'varchar', length: 1000, default: '' })
  decisionComment!: string;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
