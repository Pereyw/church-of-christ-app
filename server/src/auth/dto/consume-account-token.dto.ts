import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class ConsumeAccountTokenDto {
  @IsString()
  @MinLength(40)
  @MaxLength(128)
  token!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(256)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, {
    message: 'Password must include an uppercase letter, a lowercase letter, and a number',
  })
  password!: string;
}
