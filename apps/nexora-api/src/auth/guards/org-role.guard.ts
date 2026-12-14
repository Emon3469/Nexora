import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { and, eq, isNull } from 'drizzle-orm';
import type { OrgRole } from '@nexora/types';
import { DrizzleService } from '../../database/drizzle.service';
import { organizations, orgMembers } from '../../database/schema';
import { ORG_ROLE_KEY } from '../decorators/require-org-role.decorator';
import type { AppRequest } from '../../common/request.types';

/**
 * Must run after JwtAuthGuard. Checks the user is an active member of the
 * organization in the `:slug` route param and, when @RequireOrgRole is set,
 * that they hold one of the required roles.
 */
@Injectable()
export class OrgRoleGuard implements CanActivate {
  constructor(
    private readonly drizzle: DrizzleService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<
      OrgRole[] | undefined
    >(ORG_ROLE_KEY, [context.getHandler(), context.getClass()]);

    const request = context.switchToHttp().getRequest<AppRequest>();
    const user = request.user;
    if (!user) throw new UnauthorizedException();

    const orgSlug = request.params['slug'];
    if (typeof orgSlug !== 'string' || !orgSlug) throw new NotFoundException('Organization not found');

    const [member] = await this.drizzle.db
      .select({ role: orgMembers.role })
      .from(orgMembers)
      .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
      .where(
        and(
          eq(organizations.slug, orgSlug),
          eq(orgMembers.userId, user.sub),
          isNull(orgMembers.removedAt),
        ),
      )
      .limit(1);

    if (!member) {
      throw new NotFoundException('Organization not found');
    }

    if (requiredRoles?.length && !requiredRoles.includes(member.role)) {
      throw new ForbiddenException('Insufficient permissions');
    }

    request.memberRole = member.role;
    return true;
  }
}
