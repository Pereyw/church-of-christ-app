import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { User } from './user.entity';

export type ServiceSession = 'wednesday' | 'friday' | 'sunday';
export type AttendanceBreakdown = { men: number; women: number; children: number; visitors: number };

@Entity({ name: 'attendance_records' })
@Index('uq_attendance_service_date', ['serviceId', 'serviceDate'], { unique: true })
@Index('ix_attendance_service_date', ['serviceId', 'serviceDate'])
export class AttendanceRecord {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'service_id', type: 'enum', enum: ['wednesday', 'friday', 'sunday'], enumName: 'service_session_enum' })
  serviceId!: ServiceSession;

  @Column({ name: 'service_date', type: 'date' })
  serviceDate!: string;

  @Column({ type: 'integer' })
  count!: number;

  @Column({ name: 'in_person', type: 'jsonb', nullable: true })
  inPerson!: AttendanceBreakdown | null;

  @Column({ type: 'jsonb', nullable: true })
  zoom!: AttendanceBreakdown | null;

  @Column({ name: 'recorded_by_id', type: 'uuid' })
  recordedById!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'recorded_by_id' })
  recordedBy!: User;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
