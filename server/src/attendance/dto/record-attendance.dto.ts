import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, Matches, Max, Min, ValidateNested } from 'class-validator';
import { AttendanceBreakdownDto } from './attendance-breakdown.dto';

export class RecordAttendanceDto {
  @IsIn(['wednesday', 'friday', 'sunday'])
  serviceId!: 'wednesday' | 'friday' | 'sunday';

  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000)
  count!: number;

  @IsOptional()
  @ValidateNested()
  @Type(() => AttendanceBreakdownDto)
  inPerson?: AttendanceBreakdownDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => AttendanceBreakdownDto)
  zoom?: AttendanceBreakdownDto;
}
