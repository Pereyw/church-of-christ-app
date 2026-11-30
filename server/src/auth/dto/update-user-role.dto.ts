import { IsIn } from 'class-validator';

export class UpdateUserRoleDto {
  @IsIn(['administrator', 'elder', 'deacon', 'ministry_leader', 'member'])
  role!: 'administrator' | 'elder' | 'deacon' | 'ministry_leader' | 'member';
}
