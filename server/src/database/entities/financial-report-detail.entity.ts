import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from 'typeorm';
import { User } from './user.entity';

@Entity({ name: 'financial_report_details' })
@Unique('uq_financial_report_details_period', ['periodKey'])
export class FinancialReportDetail {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'period_key', type: 'varchar', length: 12 })
  periodKey!: string;

  @Column({ name: 'opening_balance', type: 'numeric', precision: 12, scale: 2 })
  openingBalance!: string;

  @Column({ name: 'closing_cash', type: 'numeric', precision: 12, scale: 2 })
  closingCash!: string;

  @Column({ name: 'closing_bank', type: 'numeric', precision: 12, scale: 2 })
  closingBank!: string;

  @Column({ type: 'varchar', length: 2000, default: '' })
  notes!: string;

  @Column({ name: 'reviewed_by_id', type: 'uuid' })
  reviewedById!: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewedBy!: User;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
