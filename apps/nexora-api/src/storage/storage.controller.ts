import {
  All,
  Body,
  Controller,
  Delete,
  Get,
  Next,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { StorageService } from './storage.service';
import { CreateBucketDto, SaveObjectDto } from './dto/storage.dto';
import { forwardToUploadThing } from './upload-handler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { OrgRoleGuard } from '../auth/guards/org-role.guard';

/** Dashboard storage routes (cookie auth, org members only). */
@Controller('orgs/:slug/projects/:projectSlug/storage')
@UseGuards(JwtAuthGuard, OrgRoleGuard)
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Get('buckets')
  async getBuckets(
    @Param('slug') slug: string,
    @Param('projectSlug') projectSlug: string,
  ) {
    const projectId = await this.storageService.getProjectId(slug, projectSlug);
    return this.storageService.getBuckets(projectId);
  }

  @Post('buckets')
  async createBucket(
    @Param('slug') slug: string,
    @Param('projectSlug') projectSlug: string,
    @Body() dto: CreateBucketDto,
  ) {
    const projectId = await this.storageService.getProjectId(slug, projectSlug);
    return this.storageService.createBucket(projectId, dto.name, dto.access);
  }

  @Delete('buckets/:bucketId')
  async deleteBucket(
    @Param('slug') slug: string,
    @Param('projectSlug') projectSlug: string,
    @Param('bucketId', ParseUUIDPipe) bucketId: string,
  ) {
    const projectId = await this.storageService.getProjectId(slug, projectSlug);
    return this.storageService.deleteBucket(projectId, bucketId);
  }

  @Get('buckets/:bucketId/objects')
  async getObjects(
    @Param('slug') slug: string,
    @Param('projectSlug') projectSlug: string,
    @Param('bucketId', ParseUUIDPipe) bucketId: string,
  ) {
    const projectId = await this.storageService.getProjectId(slug, projectSlug);
    const bucket = await this.storageService.getBucketById(projectId, bucketId);
    return this.storageService.getObjects(bucket.id);
  }

  @All('buckets/:bucketId/upload')
  async handleUpload(
    @Req() req: Request,
    @Res() res: Response,
    @Next() next: NextFunction,
    @Param('slug') slug: string,
    @Param('projectSlug') projectSlug: string,
    @Param('bucketId', ParseUUIDPipe) bucketId: string,
  ): Promise<void> {
    const projectId = await this.storageService.getProjectId(slug, projectSlug);
    await this.storageService.getBucketById(projectId, bucketId);
    forwardToUploadThing(req, res, next);
  }

  @Post('buckets/:bucketId/objects')
  async saveObject(
    @Param('slug') slug: string,
    @Param('projectSlug') projectSlug: string,
    @Param('bucketId', ParseUUIDPipe) bucketId: string,
    @Body() file: SaveObjectDto,
  ) {
    const projectId = await this.storageService.getProjectId(slug, projectSlug);
    const bucket = await this.storageService.getBucketById(projectId, bucketId);
    return this.storageService.saveObject(bucket, file);
  }

  @Delete('objects/:objectId')
  async deleteObject(
    @Param('slug') slug: string,
    @Param('projectSlug') projectSlug: string,
    @Param('objectId', ParseUUIDPipe) objectId: string,
  ) {
    const projectId = await this.storageService.getProjectId(slug, projectSlug);
    return this.storageService.deleteObject(projectId, objectId);
  }

  @Get('objects/:objectId/signed-url')
  async getSignedUrl(
    @Param('slug') slug: string,
    @Param('projectSlug') projectSlug: string,
    @Param('objectId', ParseUUIDPipe) objectId: string,
  ) {
    const projectId = await this.storageService.getProjectId(slug, projectSlug);
    return this.storageService.getSignedUrl(projectId, objectId);
  }
}
