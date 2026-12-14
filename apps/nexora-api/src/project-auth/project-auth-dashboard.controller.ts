import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ProjectAuthService } from './project-auth.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgRoleGuard } from '../auth/guards/org-role.guard';
import { RequireOrgRole } from '../auth/decorators/require-org-role.decorator';
import { UpdateOAuthSettingsDto } from './dto/update-oauth-settings.dto';

@Controller('orgs/:slug/projects/:projectSlug/auth')
@UseGuards(JwtAuthGuard, OrgRoleGuard)
export class ProjectAuthDashboardController {
  constructor(private readonly projectAuthService: ProjectAuthService) {}

  @Get('users')
  getUsers(
    @Param('slug') slug: string,
    @Param('projectSlug') projectSlug: string,
  ) {
    return this.projectAuthService.getUsers(projectSlug, slug);
  }

  @Get('settings')
  getSettings(
    @Param('slug') slug: string,
    @Param('projectSlug') projectSlug: string,
  ) {
    return this.projectAuthService.getOAuthSettings(projectSlug, slug);
  }

  @Post('settings')
  @RequireOrgRole('admin')
  updateSettings(
    @Param('slug') slug: string,
    @Param('projectSlug') projectSlug: string,
    @Body() settings: UpdateOAuthSettingsDto,
  ) {
    return this.projectAuthService.updateOAuthSettings(
      projectSlug,
      settings,
      slug,
    );
  }
}
