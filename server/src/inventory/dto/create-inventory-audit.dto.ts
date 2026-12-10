import { IsDateString, IsUUID, Matches } from 'class-validator';

export class CreateInventoryAuditDto {
  @IsUUID()
  itemId!: string;

  @IsUUID()
  assignedToId!: string;

  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dueDate!: string;
}
