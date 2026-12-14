import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { DrizzleService } from '../database/drizzle.service';
import { orgMembers, organizations, users } from '../database/schema';
import { UpdateRoleDto } from './dto/update-role.dto';

@Injectable()
export class UsersService {
  constructor(private readonly drizzle: DrizzleService) {}

  private async getOrgId(orgSlug: string): Promise<string> {
    const [org] = await this.drizzle.db
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.slug, orgSlug))
      .limit(1);
    if (!org) throw new NotFoundException('Organization not found');
    return org.id;
  }

  async getUsers(orgSlug: string) {
    return this.drizzle.db
      .select({
        id: orgMembers.id,
        role: orgMembers.role,
        createdAt: orgMembers.createdAt,
        user: {
          id: users.id,
          name: users.name,
          email: users.email,
          avatarUrl: users.avatarUrl,
        },
      })
      .from(orgMembers)
      .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
      .innerJoin(users, eq(orgMembers.userId, users.id))
      .where(
        and(eq(organizations.slug, orgSlug), isNull(orgMembers.removedAt)),
      );
  }

  async updateRole(orgSlug: string, memberId: string, dto: UpdateRoleDto) {
    const orgId = await this.getOrgId(orgSlug);

    if (dto.role === 'developer') {
      await this.ensureNotLastAdmin(orgId, memberId);
    }

    // Scoped to the org so an admin of one org cannot edit members of another.
    const [updated] = await this.drizzle.db
      .update(orgMembers)
      .set({ role: dto.role })
      .where(
        and(
          eq(orgMembers.id, memberId),
          eq(orgMembers.orgId, orgId),
          isNull(orgMembers.removedAt),
        ),
      )
      .returning();

    if (!updated) throw new NotFoundException('Member not found');
    return updated;
  }

  async removeUser(orgSlug: string, memberId: string) {
    const orgId = await this.getOrgId(orgSlug);
    await this.ensureNotLastAdmin(orgId, memberId);

    const [updated] = await this.drizzle.db
      .update(orgMembers)
      .set({ removedAt: new Date() })
      .where(
        and(
          eq(orgMembers.id, memberId),
          eq(orgMembers.orgId, orgId),
          isNull(orgMembers.removedAt),
        ),
      )
      .returning();

    if (!updated) throw new NotFoundException('Member not found');
    return { message: 'Member removed' };
  }

  private async ensureNotLastAdmin(orgId: string, memberId: string) {
    const admins = await this.drizzle.db
      .select({ id: orgMembers.id })
      .from(orgMembers)
      .where(
        and(
          eq(orgMembers.orgId, orgId),
          eq(orgMembers.role, 'admin'),
          isNull(orgMembers.removedAt),
        ),
      );

    const targetIsAdmin = admins.some((a) => a.id === memberId);

    if (targetIsAdmin && admins.length === 1) {
      throw new BadRequestException(
        'Cannot remove or demote the last admin of an organization',
      );
    }
  }
}
