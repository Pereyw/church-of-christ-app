import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { User } from './user.entity';

export type InventoryItemKind = 'asset' | 'supply';
export type InventoryCondition = 'good' | 'fair' | 'poor' | 'damaged';
export type InventoryItemStatus = 'active' | 'retired';

@Entity({ name: 'inventory_items' })
@Index('ix_inventory_items_kind_status', ['kind', 'status'])
export class InventoryItem {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'enum', enum: ['asset', 'supply'], enumName: 'inventory_item_kind_enum' })
  kind!: InventoryItemKind;

  @Column({ type: 'varchar', length: 200 })
  name!: string;

  @Column({ type: 'varchar', length: 100 })
  category!: string;

  @Column({ type: 'varchar', length: 1000, default: '' })
  description!: string;

  @Column({ name: 'asset_tag', type: 'varchar', length: 80, nullable: true, unique: true })
  assetTag!: string | null;

  @Column({ type: 'integer' })
  quantity!: number;

  @Column({ type: 'varchar', length: 40 })
  unit!: string;

  @Column({ type: 'enum', enum: ['good', 'fair', 'poor', 'damaged'], enumName: 'inventory_condition_enum', default: 'good' })
  condition!: InventoryCondition;

  @Column({ type: 'varchar', length: 200, default: '' })
  location!: string;

  @Column({ type: 'varchar', length: 200, default: '' })
  custodian!: string;

  @Column({ name: 'unit_value', type: 'numeric', precision: 12, scale: 2, nullable: true })
  unitValue!: string | null;

  @Column({ name: 'acquired_at', type: 'date', nullable: true })
  acquiredAt!: string | null;

  @Column({ type: 'enum', enum: ['active', 'retired'], enumName: 'inventory_item_status_enum', default: 'active' })
  status!: InventoryItemStatus;

  @Column({ name: 'created_by_id', type: 'uuid' })
  createdById!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy!: User;

  @Column({ name: 'updated_by_id', type: 'uuid' })
  updatedById!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy!: User;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
