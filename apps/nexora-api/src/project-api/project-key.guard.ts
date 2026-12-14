import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PROJECT_KEY_ROLES } from '@nexora/constants';
import type { AppRequest, ProjectKeyPayload } from '../common/request.types';

export type { ProjectKeyPayload } from '../common/request.types';

const VALID_ROLES: string[] = Object.values(PROJECT_KEY_ROLES);

/** Validates the project API key (anon or service_role) sent as a Bearer token. */
@Injectable()
export class ProjectKeyGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AppRequest>();
    const authHeader = request.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing API key');
    }

    const token = authHeader.slice(7);

    let payload: ProjectKeyPayload;
    try {
      payload = this.jwtService.verify<ProjectKeyPayload>(token, {
        secret: this.configService.getOrThrow<string>('PROJECT_JWT_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid API key');
    }

    if (!payload.projectId || !VALID_ROLES.includes(payload.role)) {
      throw new UnauthorizedException('Invalid API key');
    }

    request.projectKey = payload;
    return true;
  }
}
