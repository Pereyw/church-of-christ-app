import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { User } from './user.entity';
import { ExpenseApproval } from './expense-approval.entity';

export type ExpenseRequestStatus = 'pending' | 'approved' | 'rejected' | 'paid';

@Entity({ name: 'expense_requests' })
@Index('ix_expense_requests_status_created', ['status', 'createdAt'])
@Index('ix_expense_requests_requester', ['requestedById', 'createdAt'])
export class ExpenseRequest {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 100 })
  category!: string;

  @Column({ type: 'varchar', length: 200 })
  description!: string;

  @Column({ type: 'varchar', length: 200 })
  payee!: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  amount!: string;

  @Column({ name: 'needed_by', type: 'date' })
  neededBy!: string;

  @Column({ type: 'enum', enum: ['pending', 'approved', 'rejected', 'paid'], enumName: 'expense_request_status_enum', default: 'pending' })
  status!: ExpenseRequestStatus;

  @Column({ name: 'requested_by_id', type: 'uuid' })
  requestedById!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'requested_by_id' })
  requestedBy!: User;

  @Column({ name: 'payment_method', type: 'varchar', length: 40, nullable: true })
  paymentMethod!: string | null;

  @Column({ name: 'payment_reference', type: 'varchar', length: 100, nullable: true })
  paymentReference!: string | null;

  @Column({ name: 'paid_at', type: 'timestamptz', nullable: true })
  paidAt!: Date | null;

  @Column({ name: 'paid_by_id', type: 'uuid', nullable: true })
  paidById!: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'paid_by_id' })
  paidBy!: User | null;

  @OneToMany(() => ExpenseApproval, (approval) => approval.expenseRequest)
  approvals!: ExpenseApproval[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
