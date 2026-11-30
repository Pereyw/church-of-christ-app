import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const VERSION = 1;
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const AAD = Buffer.from('graceflow-member-contact:v1');

@Injectable()
export class ContactEncryptionService {
  private readonly key: Buffer;

  constructor(config: ConfigService) {
    const encodedKey = config.getOrThrow<string>('CONTACT_ENCRYPTION_KEY');
    const key = Buffer.from(encodedKey, 'base64');
    if (key.length !== 32 || key.toString('base64') !== encodedKey) {
      throw new Error('CONTACT_ENCRYPTION_KEY must be base64 encoding of exactly 32 random bytes');
    }
    this.key = key;
  }

  encrypt(value: string | null | undefined): Buffer | null {
    const normalized = value?.trim();
    if (!normalized) return null;

    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    cipher.setAAD(AAD);
    const ciphertext = Buffer.concat([cipher.update(normalized, 'utf8'), cipher.final()]);
    return Buffer.concat([Buffer.from([VERSION]), iv, cipher.getAuthTag(), ciphertext]);
  }

  decrypt(payload: Buffer | null | undefined): string | null {
    if (!payload) return null;
    if (payload.length < 1 + IV_LENGTH + TAG_LENGTH || payload[0] !== VERSION) {
      throw new Error('Unsupported or invalid encrypted contact value');
    }

    const ivStart = 1;
    const tagStart = ivStart + IV_LENGTH;
    const ciphertextStart = tagStart + TAG_LENGTH;
    const iv = payload.subarray(ivStart, tagStart);
    const tag = payload.subarray(tagStart, ciphertextStart);
    const ciphertext = payload.subarray(ciphertextStart);
    const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
    decipher.setAAD(AAD);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  }
}