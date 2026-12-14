import type { Request } from 'express';
import type { PROJECT_KEY_ROLES } from '@nexora/constants';
import type { JwtPayload, OrgRole } from '@nexora/types';

export interface ProjectKeyPayload {
  projectId: string;
  role: (typeof PROJECT_KEY_ROLES)[keyof typeof PROJECT_KEY_ROLES];
}

/** Express request with the values our guards attach to it. */
export interface AppRequest extends Request {
  user?: JwtPayload;
  memberRole?: OrgRole;
  projectKey?: ProjectKeyPayload;
}
