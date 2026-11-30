import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { Household } from './household.entity';

export type MemberStatus = 'active' | 'new_here' | 'inactive' | 'needs_visit';

@Entity({ name: 'members' })
@Index('ix_members_ministry_group', ['ministryGroup'])
@Index('ix_members_status', ['status'])
export class Member {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'full_name', type: 'varchar', length: 200 })
  fullName!: string;

  @Column({ name: 'ministry_group', type: 'varchar', length: 120, default: 'Not assigned' })
  ministryGroup!: string;

  @Column({ type: 'varchar', length: 80, default: 'Member' })
  role!: string;

  @Column({ type: 'enum', enum: ['active', 'new_here', 'inactive', 'needs_visit'], enumName: 'member_status_enum', default: 'active' })
  status!: MemberStatus;

  @Column({ name: 'household_id', type: 'uuid', nullable: true })
  householdId!: string | null;

  @ManyToOne(() => Household, (household) => household.members, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'household_id' })
  household!: Household | null;

  @Column({ name: 'phone_ciphertext', type: 'bytea', nullable: true, select: false })
  phoneCiphertext!: Buffer | null;

  @Column({ name: 'email_ciphertext', type: 'bytea', nullable: true, select: false })
  emailCiphertext!: Buffer | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}