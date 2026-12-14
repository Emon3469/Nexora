import {
  All,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Next,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { PROJECT_KEY_ROLES } from '@nexora/constants';
import { StorageService } from './storage.service';
import { SaveObjectDto } from './dto/storage.dto';
import { forwardToUploadThing } from './upload-handler';
import { ProjectKeyGuard } from '../project-api/project-key.guard';
import type { AppRequest, ProjectKeyPayload } from '../common/request.types';

/** Public storage routes used by the nexora-js SDK (API key auth). */
@Controller('projects/:projectSlug/storage')
@UseGuards(ProjectKeyGuard)
export class ProjectStorageController {
  constructor(private readonly storageService: StorageService) {}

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

  @Get('buckets/:bucketName/objects')
  async getObjects(
    @Req() req: AppRequest,
    @Param('projectSlug') projectSlug: string,
    @Param('bucketName') bucketName: string,
  ) {
    const { projectId } = this.getProjectKey(req);
    await this.storageService.assertProjectSlug(projectId, projectSlug);
    const bucket = await this.storageService.getBucketByName(
      projectId,
      bucketName,
    );
    return this.storageService.getObjects(bucket.id);
  }

  @All('buckets/:bucketName/upload')
  async handleUpload(
    @Req() req: AppRequest,
    @Res() res: Response,
    @Next() next: NextFunction,
    @Param('projectSlug') projectSlug: string,
    @Param('bucketName') bucketName: string,
  ): Promise<void> {
    this.assertWriteAccess(req);
    const { projectId } = this.getProjectKey(req);
    await this.storageService.assertProjectSlug(projectId, projectSlug);
    await this.storageService.getBucketByName(projectId, bucketName);
    forwardToUploadThing(req, res, next);
  }

  @Post('buckets/:bucketName/objects')
  async saveObject(
    @Req() req: AppRequest,
    @Param('projectSlug') projectSlug: string,
    @Param('bucketName') bucketName: string,
    @Body() file: SaveObjectDto,
  ) {
    this.assertWriteAccess(req);
    const { projectId } = this.getProjectKey(req);
    await this.storageService.assertProjectSlug(projectId, projectSlug);
    const bucket = await this.storageService.getBucketByName(
      projectId,
      bucketName,
    );
    return this.storageService.saveObject(bucket, file);
  }

  @Delete('objects/:objectId')
  async deleteObject(
    @Req() req: AppRequest,
    @Param('projectSlug') projectSlug: string,
    @Param('objectId', ParseUUIDPipe) objectId: string,
  ) {
    this.assertWriteAccess(req);
    const { projectId } = this.getProjectKey(req);
    await this.storageService.assertProjectSlug(projectId, projectSlug);
    return this.storageService.deleteObject(projectId, objectId);
  }

  @Get('objects/:objectId/signed-url')
  async getSignedUrl(
    @Req() req: AppRequest,
    @Param('projectSlug') projectSlug: string,
    @Param('objectId', ParseUUIDPipe) objectId: string,
  ) {
    const { projectId } = this.getProjectKey(req);
    await this.storageService.assertProjectSlug(projectId, projectSlug);
    return this.storageService.getSignedUrl(projectId, objectId);
  }
}
