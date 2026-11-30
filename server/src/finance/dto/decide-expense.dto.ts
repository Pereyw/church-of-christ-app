import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class DecideExpenseDto {
  @IsIn(['approved', 'rejected'])
  decision!: 'approved' | 'rejected';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;
}
