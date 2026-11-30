import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

type EmailMessage = { to: string; subject: string; text: string; idempotencyKey: string };
type TextMessage = { to: string; body: string; channel: 'sms' | 'whatsapp' };

@Injectable()
export class NotificationService {
  constructor(private readonly config: ConfigService) {}

  async sendEmail(message: EmailMessage): Promise<string> {
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    const from = this.config.get<string>('RESEND_FROM_EMAIL');
    if (!apiKey || !from) {
      throw new ServiceUnavailableException('Transactional email delivery is not configured');
    }

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': message.idempotencyKey,
      },
      body: JSON.stringify({ from, to: [message.to], subject: message.subject, text: message.text }),
      signal: AbortSignal.timeout(15_000),
    });
    const result = await response.json().catch(() => null) as { id?: string } | null;
    if (!response.ok || !result?.id) {
      throw new ServiceUnavailableException(`Transactional email provider rejected the request (HTTP ${response.status})`);
    }
    return result.id;
  }

  async sendText(message: TextMessage): Promise<string> {
    const accountSid = this.config.get<string>('TWILIO_ACCOUNT_SID');
    const authToken = this.config.get<string>('TWILIO_AUTH_TOKEN');
    const from = message.channel === 'whatsapp'
      ? this.config.get<string>('TWILIO_WHATSAPP_FROM')
      : this.config.get<string>('TWILIO_SMS_FROM');
    const whatsappTemplateSid = message.channel === 'whatsapp'
      ? this.config.get<string>('TWILIO_WHATSAPP_CONTENT_SID')
      : undefined;
    if (!accountSid || !authToken || !from) {
      throw new ServiceUnavailableException(`${message.channel === 'whatsapp' ? 'WhatsApp' : 'SMS'} delivery is not configured`);
    }
    if (message.channel === 'whatsapp' && !whatsappTemplateSid) {
      throw new ServiceUnavailableException('WhatsApp delivery requires an approved Twilio Content template');
    }
    if (!/^\+[1-9]\d{7,14}$/.test(message.to)) {
      throw new ServiceUnavailableException('Recipient phone number is not in E.164 format');
    }

    const form = new URLSearchParams({
      To: message.channel === 'whatsapp' ? `whatsapp:${message.to}` : message.to,
      From: message.channel === 'whatsapp' && !from.startsWith('whatsapp:') ? `whatsapp:${from}` : from,
    });
    if (message.channel === 'whatsapp') {
      form.set('ContentSid', whatsappTemplateSid!);
      form.set('ContentVariables', JSON.stringify({ 1: message.body }));
    } else {
      form.set('Body', message.body);
    }
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form,
      signal: AbortSignal.timeout(15_000),
    });
    const result = await response.json().catch(() => null) as { sid?: string } | null;
    if (!response.ok || !result?.sid) {
      throw new ServiceUnavailableException(`Messaging provider rejected the request (HTTP ${response.status})`);
    }
    return result.sid;
  }
}
