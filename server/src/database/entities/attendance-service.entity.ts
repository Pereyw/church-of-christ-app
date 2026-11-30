import { Column, CreateDateColumn, Entity, Index, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { AttendanceCheckIn } from './attendance-check-in.entity';

@Entity({ name: 'attendance_services' })
@Index('uq_attendance_service_date', ['serviceDate', 'serviceId'], { unique: true })
export class AttendanceServiceRecord {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'service_date', type: 'date' })
  serviceDate!: string;

  @Column({ name: 'service_id', type: 'varchar', length: 20 })
  serviceId!: string;

  @Column({ name: 'created_by_id', type: 'uuid' })
  createdById!: string;

  @OneToMany(() => AttendanceCheckIn, (checkIn) => checkIn.service)
  checkIns!: AttendanceCheckIn[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
