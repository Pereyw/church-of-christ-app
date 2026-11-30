import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { User } from './user.entity';
import { ExpenseRequest } from './expense-request.entity';

export type ExpenseApprovalDecision = 'pending' | 'approved' | 'rejected' | 'not_required';

@Entity({ name: 'expense_approvals' })
@Index('uq_expense_approvals_request_leader', ['expenseRequestId', 'leaderId'], { unique: true })
@Index('ix_expense_approvals_leader_pending', ['leaderId', 'decision'])
export class ExpenseApproval {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'expense_request_id', type: 'uuid' })
  expenseRequestId!: string;

  @ManyToOne(() => ExpenseRequest, (request) => request.approvals, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'expense_request_id' })
  expenseRequest!: ExpenseRequest;

  @Column({ name: 'leader_id', type: 'uuid' })
  leaderId!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'leader_id' })
  leader!: User;

  @Column({ type: 'enum', enum: ['pending', 'approved', 'rejected', 'not_required'], enumName: 'expense_approval_decision_enum', default: 'pending' })
  decision!: ExpenseApprovalDecision;

  @Column({ type: 'varchar', length: 500, nullable: true })
  comment!: string | null;

  @Column({ name: 'decided_at', type: 'timestamptz', nullable: true })
  decidedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
