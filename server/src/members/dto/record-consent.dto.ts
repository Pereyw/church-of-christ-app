import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class RecordConsentDto {
  @IsIn(['opted_in', 'opted_out'])
  decision!: 'opted_in' | 'opted_out';

  @IsString()
  @IsIn(['self_service', 'written_form', 'verbal_recorded', 'admin_recorded', 'sms_keyword', 'whatsapp_keyword'])
  source!: string;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(500)
  evidenceReference?: string;
}