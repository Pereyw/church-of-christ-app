import { ArrayNotEmpty, ArrayUnique, IsArray, IsEnum, IsISO8601, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { CommunicationChannel } from '../../database/entities/member-channel-consent.entity';
import { BroadcastKind } from '../../database/entities/broadcast.entity';

export class CreateBroadcastDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  title!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  body!: string;

  @IsEnum(['weekly_program', 'announcement'])
  kind!: BroadcastKind;

  @IsEnum(['all', 'ministry_group'])
  audienceType!: 'all' | 'ministry_group';

  @IsOptional()
  @IsString()
  @MaxLength(120)
  audienceValue?: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsEnum(['whatsapp', 'sms', 'email'], { each: true })
  channels!: CommunicationChannel[];

  @IsOptional()
  @IsISO8601()
  scheduledAt?: string;
}
