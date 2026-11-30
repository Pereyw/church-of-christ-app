import { IsEmail, IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export class InviteUserDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  fullName!: string;

  @IsIn(['administrator', 'elder', 'deacon', 'ministry_leader', 'member'])
  role!: 'administrator' | 'elder' | 'deacon' | 'ministry_leader' | 'member';
}
