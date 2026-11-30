import { Column, CreateDateColumn, Entity, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { BroadcastRecipient } from './broadcast-recipient.entity';

export type BroadcastKind = 'weekly_program' | 'announcement';
export type BroadcastStatus = 'draft' | 'scheduled' | 'queued' | 'sending' | 'completed' | 'cancelled' | 'failed';

@Entity({ name: 'broadcasts' })
export class Broadcast {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 100 })
  title!: string;

  @Column({ type: 'text' })
  body!: string;

  @Column({ type: 'enum', enum: ['weekly_program', 'announcement'], enumName: 'broadcast_kind_enum' })
  kind!: BroadcastKind;

  @Column({ name: 'audience_type', type: 'varchar', length: 40 })
  audienceType!: string;

  @Column({ name: 'audience_value', type: 'varchar', length: 120, nullable: true })
  audienceValue!: string | null;

  @Column({ type: 'enum', enum: ['draft', 'scheduled', 'queued', 'sending', 'completed', 'cancelled', 'failed'], enumName: 'broadcast_status_enum', default: 'draft' })
  status!: BroadcastStatus;

  @Column({ name: 'scheduled_at', type: 'timestamptz', nullable: true })
  scheduledAt!: Date | null;

  @Column({ name: 'created_by', type: 'varchar', length: 120, nullable: true })
  createdBy!: string | null;

  @OneToMany(() => BroadcastRecipient, (recipient) => recipient.broadcast)
  recipients!: BroadcastRecipient[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}