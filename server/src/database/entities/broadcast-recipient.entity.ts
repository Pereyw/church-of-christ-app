import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Broadcast } from './broadcast.entity';
import { Member } from './member.entity';

export type RecipientDeliveryStatus = 'queued' | 'sending' | 'sent' | 'delivered' | 'failed' | 'undelivered' | 'cancelled';

@Entity({ name: 'broadcast_recipients' })
@Index('uq_broadcast_recipient_channel', ['broadcastId', 'memberId', 'channel'], { unique: true })
@Index('ix_broadcast_recipients_status', ['status', 'createdAt'])
export class BroadcastRecipient {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'broadcast_id', type: 'uuid' })
  broadcastId!: string;

  @ManyToOne(() => Broadcast, (broadcast) => broadcast.recipients, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'broadcast_id' })
  broadcast!: Broadcast;

  @Column({ name: 'member_id', type: 'uuid' })
  memberId!: string;

  @ManyToOne(() => Member, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'member_id' })
  member!: Member;

  @Column({ type: 'enum', enum: ['whatsapp', 'sms', 'email'], enumName: 'communication_channel_enum' })
  channel!: 'whatsapp' | 'sms' | 'email';

  @Column({ type: 'enum', enum: ['queued', 'sending', 'sent', 'delivered', 'failed', 'undelivered', 'cancelled'], enumName: 'recipient_delivery_status_enum', default: 'queued' })
  status!: RecipientDeliveryStatus;

  @Column({ name: 'provider_message_id', type: 'varchar', length: 160, nullable: true })
  providerMessageId!: string | null;

  @Column({ name: 'failure_reason', type: 'text', nullable: true })
  failureReason!: string | null;

  @Column({ name: 'attempt_count', type: 'integer', default: 0 })
  attemptCount!: number;

  @Column({ name: 'last_attempt_at', type: 'timestamptz', nullable: true })
  lastAttemptAt!: Date | null;

  @Column({ name: 'sent_at', type: 'timestamptz', nullable: true })
  sentAt!: Date | null;

  @Column({ name: 'delivered_at', type: 'timestamptz', nullable: true })
  deliveredAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}