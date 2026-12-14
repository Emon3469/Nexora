import { IsIn } from 'class-validator';
import { ORG_ROLES } from '@nexora/constants';
import type { OrgRole } from '@nexora/types';

export class UpdateRoleDto {
  @IsIn(Object.values(ORG_ROLES))
  role!: OrgRole;
}
