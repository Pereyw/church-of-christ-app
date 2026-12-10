import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class CompleteInventoryAuditDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  actualQuantity!: number;

  @IsOptional()
  @IsIn(['good', 'fair', 'poor', 'damaged'])
  actualCondition?: 'good' | 'fair' | 'poor' | 'damaged';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  actualLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
