import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

export class AttendanceBreakdownDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000)
  men!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000)
  women!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000)
  children!: number;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000)
  visitors!: number;
}
