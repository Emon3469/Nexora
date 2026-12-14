import { SetMetadata } from '@nestjs/common';
import type { OrgRole } from '@nexora/types';

export const ORG_ROLE_KEY = 'orgRoles';

/** Restrict a route to members holding one of the given org roles. */
export const RequireOrgRole = (...roles: OrgRole[]) =>
  SetMetadata(ORG_ROLE_KEY, roles);
