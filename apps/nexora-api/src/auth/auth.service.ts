import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService, type JwtSignOptions } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Response } from 'express';
import * as bcrypt from 'bcrypt';
import { eq } from 'drizzle-orm';
import { COOKIE_KEYS } from '@nexora/constants';
import type { AuthTokens, JwtPayload } from '@nexora/types';
import { DrizzleService } from '../database/drizzle.service';
import { users, organizations, orgMembers } from '../database/schema';
import { generateSlug } from '../common/slug';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

type ExpiresIn = JwtSignOptions['expiresIn'];

const ACCESS_COOKIE_MAX_AGE = 15 * 60 * 1000; // 15 minutes
const REFRESH_COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days

@Injectable()
export class AuthService {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private cookieOptions(maxAge: number): CookieOptions {
    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production';
    return {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
      path: '/',
      maxAge,
    };
  }

  setTokenCookies(res: Response, tokens: AuthTokens) {
    res.cookie(
      COOKIE_KEYS.ACCESS_TOKEN,
      tokens.accessToken,
      this.cookieOptions(ACCESS_COOKIE_MAX_AGE),
    );
    res.cookie(
      COOKIE_KEYS.REFRESH_TOKEN,
      tokens.refreshToken,
      this.cookieOptions(REFRESH_COOKIE_MAX_AGE),
    );
  }

  clearTokenCookies(res: Response) {
    // Options must match the ones used to set the cookies or the browser keeps them.
    const { maxAge: _maxAge, ...options } = this.cookieOptions(0);
    res.clearCookie(COOKIE_KEYS.ACCESS_TOKEN, options);
    res.clearCookie(COOKIE_KEYS.REFRESH_TOKEN, options);
  }

  private signTokens(userId: string, email: string): AuthTokens {
    const payload: JwtPayload = { sub: userId, email };

    const accessToken = this.jwtService.sign(payload, {
      secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      expiresIn: (this.configService.get<string>('JWT_ACCESS_EXPIRES_IN') ??
        '15m') as ExpiresIn,
    });

    const refreshToken = this.jwtService.sign(payload, {
      secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      expiresIn: (this.configService.get<string>('JWT_REFRESH_EXPIRES_IN') ??
        '7d') as ExpiresIn,
    });

    return { accessToken, refreshToken };
  }

  /** Every new account gets a personal organization where it is admin. */
  private async createPersonalOrg(userId: string, name: string) {
    const [org] = await this.drizzle.db
      .insert(organizations)
      .values({
        name: `${name}'s Org`,
        slug: generateSlug(`${name}-org`),
      })
      .returning();

    await this.drizzle.db.insert(orgMembers).values({
      orgId: org.id,
      userId,
      role: 'admin',
    });
  }

  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase();
    const existing = await this.drizzle.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (existing.length > 0) {
      throw new ConflictException('Email already in use');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const [user] = await this.drizzle.db
      .insert(users)
      .values({ email, name: dto.name, passwordHash })
      .returning();

    await this.createPersonalOrg(user.id, dto.name);
    return this.signTokens(user.id, user.email);
  }

  async login(dto: LoginDto) {
    const [user] = await this.drizzle.db
      .select()
      .from(users)
      .where(eq(users.email, dto.email.toLowerCase()))
      .limit(1);

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordMatch = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatch) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.signTokens(user.id, user.email);
  }

  async refreshTokens(refreshToken: string) {
    let payload: JwtPayload;
    try {
      payload = this.jwtService.verify<JwtPayload>(refreshToken, {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }

    const [user] = await this.drizzle.db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.id, payload.sub))
      .limit(1);

    if (!user) throw new UnauthorizedException('Invalid refresh token');
    return this.signTokens(user.id, user.email);
  }

  async handleOAuthUser(profile: {
    email: string;
    name: string;
    avatarUrl: string | null;
  }) {
    const email = profile.email.toLowerCase();
    let [user] = await this.drizzle.db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (!user) {
      [user] = await this.drizzle.db
        .insert(users)
        .values({ email, name: profile.name, avatarUrl: profile.avatarUrl })
        .returning();

      await this.createPersonalOrg(user.id, profile.name);
    }

    return this.signTokens(user.id, user.email);
  }

  getGoogleAuthUrl() {
    const params = new URLSearchParams({
      client_id: this.configService.getOrThrow<string>('GOOGLE_CLIENT_ID'),
      redirect_uri: this.configService.getOrThrow<string>('GOOGLE_CALLBACK_URL'),
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'offline',
    });

    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  async handleGoogleCallback(code: string) {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: this.configService.getOrThrow<string>('GOOGLE_CLIENT_ID'),
        client_secret: this.configService.getOrThrow<string>(
          'GOOGLE_CLIENT_SECRET',
        ),
        redirect_uri: this.configService.getOrThrow<string>(
          'GOOGLE_CALLBACK_URL',
        ),
        grant_type: 'authorization_code',
      }),
    });

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new UnauthorizedException('Google sign-in failed');
    }

    const profileRes = await fetch(
      'https://www.googleapis.com/oauth2/v3/userinfo',
      { headers: { Authorization: `Bearer ${tokenData.access_token}` } },
    );

    const profile = (await profileRes.json()) as {
      email?: string;
      name?: string;
      picture?: string | null;
    };

    if (!profileRes.ok || !profile.email) {
      throw new BadRequestException('Could not read email from Google');
    }

    return this.handleOAuthUser({
      email: profile.email,
      name: profile.name ?? profile.email.split('@')[0],
      avatarUrl: profile.picture ?? null,
    });
  }

  getGithubAuthUrl() {
    const params = new URLSearchParams({
      client_id: this.configService.getOrThrow<string>('GITHUB_CLIENT_ID'),
      redirect_uri: this.configService.getOrThrow<string>('GITHUB_CALLBACK_URL'),
      scope: 'read:user user:email',
    });

    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  async handleGithubCallback(code: string) {
    const tokenRes = await fetch(
      'https://github.com/login/oauth/access_token',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          client_id: this.configService.getOrThrow<string>('GITHUB_CLIENT_ID'),
          client_secret: this.configService.getOrThrow<string>(
            'GITHUB_CLIENT_SECRET',
          ),
          code,
          redirect_uri: this.configService.getOrThrow<string>(
            'GITHUB_CALLBACK_URL',
          ),
        }),
      },
    );

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new UnauthorizedException('GitHub sign-in failed');
    }

    const githubHeaders = {
      Authorization: `Bearer ${tokenData.access_token}`,
      Accept: 'application/vnd.github+json',
    };

    const profileRes = await fetch('https://api.github.com/user', {
      headers: githubHeaders,
    });
    const profile = (await profileRes.json()) as {
      email: string | null;
      name: string | null;
      login: string;
      avatar_url: string | null;
    };

    let email = profile.email;
    if (!email) {
      const emailRes = await fetch('https://api.github.com/user/emails', {
        headers: githubHeaders,
      });
      const emails = (await emailRes.json()) as {
        email: string;
        primary: boolean;
        verified: boolean;
      }[];
      email = Array.isArray(emails)
        ? (emails.find((e) => e.primary && e.verified)?.email ?? null)
        : null;
    }

    if (!email) {
      throw new BadRequestException(
        'Your GitHub account has no verified primary email',
      );
    }

    return this.handleOAuthUser({
      email,
      name: profile.name ?? profile.login,
      avatarUrl: profile.avatar_url ?? null,
    });
  }
}
