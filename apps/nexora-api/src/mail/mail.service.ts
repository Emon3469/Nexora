import {
  Injectable,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';

@Injectable()
export class MailService {
  private client: Resend | null = null;

  constructor(private readonly configService: ConfigService) {}

  // Created lazily: `new Resend()` throws without a key, which would crash
  // the whole app at startup when email is not configured yet.
  private getClient(): Resend {
    if (!this.client) {
      const apiKey = this.configService.get<string>('RESEND_API_KEY');
      if (!apiKey) {
        throw new ServiceUnavailableException(
          'Email is not configured (RESEND_API_KEY is missing)',
        );
      }
      this.client = new Resend(apiKey);
    }
    return this.client;
  }

  async send(options: { to: string; subject: string; html: string }) {
    const from =
      this.configService.get<string>('MAIL_FROM') ??
      'Nexora <onboarding@resend.dev>';

    const { error } = await this.getClient().emails.send({ from, ...options });
    if (error) {
      throw new InternalServerErrorException(
        `Failed to send email: ${error.message}`,
      );
    }
  }
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
