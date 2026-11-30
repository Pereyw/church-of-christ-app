import { Type } from 'class-transformer';
import { IsNumber, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class SaveReportDetailsDto {
  @IsString()
  @Matches(/^\d{4}-(\d{2}|Q[1-4]|YEAR)$/)
  periodKey!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  openingBalance!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  closingCash!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  closingBank!: number;

  @IsString()
  @MaxLength(2000)
  notes!: string;
}
