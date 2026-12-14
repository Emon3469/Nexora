import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { PROJECT_KEY_ROLES } from '@nexora/constants';
import { ProjectApiService } from './project-api.service';
import { ProjectKeyGuard } from './project-key.guard';
import type { AppRequest, ProjectKeyPayload } from '../common/request.types';

@Controller('projects/:projectSlug/rest')
@UseGuards(ProjectKeyGuard)
export class ProjectApiController {
  constructor(private readonly projectApiService: ProjectApiService) {}

  private getProjectKey(req: AppRequest): ProjectKeyPayload {
    return req.projectKey as ProjectKeyPayload;
  }

  private assertWriteAccess(req: AppRequest): void {
    if (this.getProjectKey(req).role !== PROJECT_KEY_ROLES.SERVICE_ROLE) {
      throw new ForbiddenException(
        'Write operations require the service role key',
      );
    }
  }

  @Get(':table')
  getRows(
    @Req() req: AppRequest,
    @Param('projectSlug') projectSlug: string,
    @Param('table') table: string,
    @Query() query: Record<string, unknown>,
  ) {
    const { projectId } = this.getProjectKey(req);
    return this.projectApiService.getRows(projectId, projectSlug, table, query);
  }

  @Post(':table')
  insertRow(
    @Req() req: AppRequest,
    @Param('projectSlug') projectSlug: string,
    @Param('table') table: string,
    @Body() body: Record<string, unknown>,
  ) {
    this.assertWriteAccess(req);
    const { projectId } = this.getProjectKey(req);
    return this.projectApiService.insertRow(projectId, projectSlug, table, body);
  }

  @Patch(':table/:id')
  updateRow(
    @Req() req: AppRequest,
    @Param('projectSlug') projectSlug: string,
    @Param('table') table: string,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    this.assertWriteAccess(req);
    const { projectId } = this.getProjectKey(req);
    return this.projectApiService.updateRow(
      projectId,
      projectSlug,
      table,
      id,
      body,
    );
  }

  @Delete(':table/:id')
  deleteRow(
    @Req() req: AppRequest,
    @Param('projectSlug') projectSlug: string,
    @Param('table') table: string,
    @Param('id') id: string,
  ) {
    this.assertWriteAccess(req);
    const { projectId } = this.getProjectKey(req);
    return this.projectApiService.deleteRow(projectId, projectSlug, table, id);
  }
}
