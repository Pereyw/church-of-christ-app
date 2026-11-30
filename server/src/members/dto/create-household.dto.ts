import { IsString, MaxLength, MinLength } from 'class-validator';

export class CreateHouseholdDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name!: string;
}
