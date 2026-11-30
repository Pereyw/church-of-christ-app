import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { AttendanceServiceRecord } from './attendance-service.entity';
import { Member } from './member.entity';

@Entity({ name: 'attendance_check_ins' })
export class AttendanceCheckIn {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'service_id', type: 'uuid' })
  serviceId!: string;

  @ManyToOne(() => AttendanceServiceRecord, (service) => service.checkIns, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'service_id' })
  service!: AttendanceServiceRecord;

  @Column({ name: 'member_id', type: 'uuid', nullable: true })
  memberId!: string | null;

  @ManyToOne(() => Member, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'member_id' })
  member!: Member | null;

  @Column({ name: 'visitor_name', type: 'varchar', length: 200, nullable: true })
  visitorName!: string | null;

  @Column({ name: 'checked_in_by_id', type: 'uuid' })
  checkedInById!: string;

  @CreateDateColumn({ name: 'checked_in_at', type: 'timestamptz' })
  checkedInAt!: Date;

  @Column({ name: 'checked_out_by_id', type: 'uuid', nullable: true })
  checkedOutById!: string | null;

  @Column({ name: 'checked_out_at', type: 'timestamptz', nullable: true })
  checkedOutAt!: Date | null;

  @Column({ name: 'picked_up_by_member_id', type: 'uuid', nullable: true })
  pickedUpByMemberId!: string | null;

  @ManyToOne(() => Member, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'picked_up_by_member_id' })
  pickedUpBy!: Member | null;
}
