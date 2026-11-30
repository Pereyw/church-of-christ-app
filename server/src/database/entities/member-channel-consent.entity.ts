import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Member } from './member.entity';

export type CommunicationChannel = 'whatsapp' | 'sms' | 'email';
export type ConsentDecision = 'opted_in' | 'opted_out';

@Entity({ name: 'member_channel_consents' })
@Index('ix_member_consents_latest', ['memberId', 'channel', 'recordedAt'])
export class MemberChannelConsent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'member_id', type: 'uuid' })
  memberId!: string;

  @ManyToOne(() => Member, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'member_id' })
  member!: Member;

  @Column({ type: 'enum', enum: ['whatsapp', 'sms', 'email'], enumName: 'communication_channel_enum' })
  channel!: CommunicationChannel;

  @Column({ type: 'enum', enum: ['opted_in', 'opted_out'], enumName: 'consent_decision_enum' })
  decision!: ConsentDecision;

  @Column({ type: 'varchar', length: 80 })
  source!: string;

  @Column({ type: 'text', nullable: true })
  evidence!: string | null;

  @Column({ name: 'recorded_by', type: 'varchar', length: 120, nullable: true })
  recordedBy!: string | null;

  @CreateDateColumn({ name: 'recorded_at', type: 'timestamptz' })
  recordedAt!: Date;
}