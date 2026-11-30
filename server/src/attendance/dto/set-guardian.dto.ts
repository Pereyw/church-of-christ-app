import { IsUUID } from 'class-validator';

export class SetGuardianDto {
  @IsUUID()
  guardianMemberId!: string;
}
