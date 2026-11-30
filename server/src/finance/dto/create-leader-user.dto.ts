import { IsEmail, IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateLeaderUserDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  fullName!: string;

  @IsIn(['elder', 'deacon', 'ministry_leader'])
  role!: 'elder' | 'deacon' | 'ministry_leader';
}
