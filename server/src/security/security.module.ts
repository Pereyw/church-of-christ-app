import { Module } from '@nestjs/common';
import { ContactEncryptionService } from './contact-encryption.service';

@Module({ providers: [ContactEncryptionService], exports: [ContactEncryptionService] })
export class SecurityModule {}