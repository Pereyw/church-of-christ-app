import { IsString, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  @MinLength(12)
  @MaxLength(256)
  currentPassword!: string;

  @IsString()
  @MinLength(16)
  @MaxLength(256)
  newPassword!: string;
}
