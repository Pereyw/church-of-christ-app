import { IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateHouseholdDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;
}
