import { BadRequestException, Injectable } from '@nestjs/common';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { and, eq, isNull } from 'drizzle-orm';
import { INVITE_EXPIRES_IN } from '@nexora/constants';
import { DrizzleService } from '../database/drizzle.service';
import { organizations, orgMembers, users } from '../database/schema';
import { MailService, escapeHtml } from '../mail/mail.service';

interface InvitePayload {
  email: string;
  orgId: string;
  orgName: string;
}

@Injectable()
export class InviteService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly mailService: MailService,
  ) {}

  async sendInvite(orgSlug: string, rawEmail: string) {
    const email = rawEmail.toLowerCase();
    const [org] = await this.drizzle.db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, orgSlug))
      .limit(1);

    if (!org) throw new BadRequestException('Organization not found');

    const [existingUser] = await this.drizzle.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existingUser) {
      const [existingMember] = await this.drizzle.db
        .select({ id: orgMembers.id })
        .from(orgMembers)
        .where(
          and(
            eq(orgMembers.orgId, org.id),
            eq(orgMembers.userId, existingUser.id),
            isNull(orgMembers.removedAt),
          ),
        )
        .limit(1);

      if (existingMember) {
        throw new BadRequestException(
          'User is already a member of this organization',
        );
      }
    }

    const payload: InvitePayload = { email, orgId: org.id, orgName: org.name };
    const token = this.jwtService.sign(payload, {
      secret: this.configService.getOrThrow<string>('INVITE_SECRET'),
      expiresIn: INVITE_EXPIRES_IN as JwtSignOptions['expiresIn'],
    });

    const apiUrl = this.configService.getOrThrow<string>('API_URL');
    const inviteUrl = `${apiUrl}/auth/invite/accept?token=${encodeURIComponent(token)}`;
    const orgName = escapeHtml(org.name);

    await this.mailService.send({
      to: email,
      subject: `You've been invited to join ${org.name} on Nexora`,
      html: `
        <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
          <h2>You're invited to join ${orgName}</h2>
          <p>Someone has invited you to collaborate on Nexora.</p>
          <a
            href="${inviteUrl}"
            style="display: inline-block; background: #000; color: #fff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; margin: 16px 0;">
            Accept invite
          </a>
          <p style="color: #999; font-size: 13px;">This link expires in 24 hours.</p>
        </div>
      `,
    });

    return { message: 'Invite sent' };
  }

  async acceptInvite(token: string) {
    let payload: InvitePayload;

    try {
      payload = this.jwtService.verify<InvitePayload>(token, {
        secret: this.configService.getOrThrow<string>('INVITE_SECRET'),
      });
    } catch {
      throw new BadRequestException('Invalid or expired invite link');
    }

    let [user] = await this.drizzle.db
      .select()
      .from(users)
      .where(eq(users.email, payload.email))
      .limit(1);

    if (!user) {
      [user] = await this.drizzle.db
        .insert(users)
        .values({ email: payload.email })
        .returning();
    }

    const [existing] = await this.drizzle.db
      .select({ id: orgMembers.id })
      .from(orgMembers)
      .where(
        and(
          eq(orgMembers.orgId, payload.orgId),
          eq(orgMembers.userId, user.id),
          isNull(orgMembers.removedAt),
        ),
      )
      .limit(1);

    if (existing) {
      return { message: 'Already a member' };
    }

    await this.drizzle.db.insert(orgMembers).values({
      orgId: payload.orgId,
      userId: user.id,
      role: 'developer',
    });

    return { message: 'Invite accepted', email: user.email };
  }
}
