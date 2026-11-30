import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class RecordExpensePaymentDto {
  @IsIn(['Cash', 'Mobile Money', 'Bank transfer', 'Card', 'Cheque', 'Other'])
  paymentMethod!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  paymentReference?: string;
}
