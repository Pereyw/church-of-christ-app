import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CheckInDto {
  @IsString()
  @MaxLength(20)
  serviceId!: string;

  @IsString()
  @MaxLength(10)
  date!: string;

  @IsOptional()
  @IsUUID()
  memberId?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  visitorName?: string;
}
