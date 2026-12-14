import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { InviteService } from './invite.service';
import { UpdateRoleDto } from './dto/update-role.dto';
import { InviteUserDto } from './dto/invite-user.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgRoleGuard } from '../auth/guards/org-role.guard';
import { RequireOrgRole } from '../auth/decorators/require-org-role.decorator';

/** `:memberId` is the org membership id (org_members.id), not the user id. */
@Controller('orgs/:slug/users')
@UseGuards(JwtAuthGuard, OrgRoleGuard)
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly inviteService: InviteService,
  ) {}

  @Get()
  getUsers(@Param('slug') slug: string) {
    return this.usersService.getUsers(slug);
  }

  @Patch(':memberId/role')
  @RequireOrgRole('admin')
  updateRole(
    @Param('slug') slug: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.usersService.updateRole(slug, memberId, dto);
  }

  @Delete(':memberId')
  @RequireOrgRole('admin')
  removeUser(
    @Param('slug') slug: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ) {
    return this.usersService.removeUser(slug, memberId);
  }

  @Post('invite')
  @RequireOrgRole('admin')
  sendInvite(@Param('slug') slug: string, @Body() dto: InviteUserDto) {
    return this.inviteService.sendInvite(slug, dto.email);
  }
}
