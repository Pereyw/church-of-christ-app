import { IsBoolean } from 'class-validator';

export class UpdateLeaderActiveDto {
  @IsBoolean()
  isActive!: boolean;
}
