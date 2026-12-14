import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { UTApi } from 'uploadthing/server';
import type { BucketAccess } from '@nexora/types';
import { DrizzleService } from '../database/drizzle.service';
import {
  projects,
  organizations,
  storageBuckets,
  storageObjects,
} from '../database/schema';
import type { SaveObjectDto } from './dto/storage.dto';

@Injectable()
export class StorageService {
  private utapiInstance: UTApi | null = null;

  constructor(private readonly drizzle: DrizzleService) {}

  // Lazy so the app can boot before UPLOADTHING_TOKEN is configured.
  private get utapi(): UTApi {
    this.utapiInstance ??= new UTApi();
    return this.utapiInstance;
  }

  /** Resolves a project inside an organization (dashboard routes). */
  async getProjectId(orgSlug: string, projectSlug: string): Promise<string> {
    const [row] = await this.drizzle.db
      .select({ id: projects.id })
      .from(projects)
      .innerJoin(organizations, eq(projects.orgId, organizations.id))
      .where(
        and(eq(organizations.slug, orgSlug), eq(projects.slug, projectSlug)),
      )
      .limit(1);

    if (!row) throw new NotFoundException('Project not found');
    return row.id;
  }

  /** Checks that a project API key is used against its own project URL. */
  async assertProjectSlug(
    projectId: string,
    projectSlug: string,
  ): Promise<void> {
    const [project] = await this.drizzle.db
      .select({ slug: projects.slug })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (!project) throw new NotFoundException('Project not found');

    if (project.slug !== projectSlug) {
      throw new ForbiddenException('API key does not match this project URL');
    }
  }

  async getBuckets(projectId: string) {
    return this.drizzle.db
      .select()
      .from(storageBuckets)
      .where(eq(storageBuckets.projectId, projectId));
  }

  async createBucket(projectId: string, name: string, access: BucketAccess) {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new BadRequestException('Bucket name is required');
    }

    const [existing] = await this.drizzle.db
      .select({ id: storageBuckets.id })
      .from(storageBuckets)
      .where(
        and(
          eq(storageBuckets.projectId, projectId),
          eq(storageBuckets.name, trimmed),
        ),
      )
      .limit(1);
    if (existing) {
      throw new BadRequestException('A bucket with this name already exists');
    }

    const [bucket] = await this.drizzle.db
      .insert(storageBuckets)
      .values({ projectId, name: trimmed, access })
      .returning();

    return bucket;
  }

  async getBucketById(projectId: string, bucketId: string) {
    const [bucket] = await this.drizzle.db
      .select()
      .from(storageBuckets)
      .where(
        and(
          eq(storageBuckets.id, bucketId),
          eq(storageBuckets.projectId, projectId),
        ),
      )
      .limit(1);

    if (!bucket) throw new NotFoundException('Bucket not found');
    return bucket;
  }

  async getBucketByName(projectId: string, bucketName: string) {
    const [bucket] = await this.drizzle.db
      .select()
      .from(storageBuckets)
      .where(
        and(
          eq(storageBuckets.projectId, projectId),
          eq(storageBuckets.name, bucketName),
        ),
      )
      .limit(1);

    if (!bucket) throw new NotFoundException('Bucket not found');
    return bucket;
  }

  async deleteBucket(projectId: string, bucketId: string) {
    const bucket = await this.getBucketById(projectId, bucketId);

    const objects = await this.drizzle.db
      .select({ utKey: storageObjects.utKey })
      .from(storageObjects)
      .where(eq(storageObjects.bucketId, bucket.id));

    if (objects.length > 0) {
      await this.utapi.deleteFiles(objects.map((o) => o.utKey));
    }

    await this.drizzle.db
      .delete(storageBuckets)
      .where(eq(storageBuckets.id, bucket.id));

    return { message: 'Bucket deleted' };
  }

  async getObjects(bucketId: string) {
    return this.drizzle.db
      .select()
      .from(storageObjects)
      .where(eq(storageObjects.bucketId, bucketId));
  }

  async saveObject(
    bucket: { id: string; access: BucketAccess },
    file: SaveObjectDto,
  ) {
    // Private buckets never expose a public URL; use a signed URL instead.
    const url = bucket.access === 'public' ? file.url : '';

    const [object] = await this.drizzle.db
      .insert(storageObjects)
      .values({
        bucketId: bucket.id,
        name: file.name,
        size: file.size,
        mimeType: file.type || 'application/octet-stream',
        utKey: file.utKey,
        url,
      })
      .returning();

    return object;
  }

  /** Finds an object and makes sure it belongs to the given project. */
  private async getObjectForProject(projectId: string, objectId: string) {
    const [row] = await this.drizzle.db
      .select({ object: storageObjects })
      .from(storageObjects)
      .innerJoin(storageBuckets, eq(storageObjects.bucketId, storageBuckets.id))
      .where(
        and(
          eq(storageObjects.id, objectId),
          eq(storageBuckets.projectId, projectId),
        ),
      )
      .limit(1);

    if (!row) throw new NotFoundException('File not found');
    return row.object;
  }

  async deleteObject(projectId: string, objectId: string) {
    const object = await this.getObjectForProject(projectId, objectId);

    await this.utapi.deleteFiles(object.utKey);
    await this.drizzle.db
      .delete(storageObjects)
      .where(eq(storageObjects.id, object.id));

    return { message: 'File deleted' };
  }

  async getSignedUrl(projectId: string, objectId: string) {
    const object = await this.getObjectForProject(projectId, objectId);

    const { ufsUrl } = await this.utapi.generateSignedURL(object.utKey, {
      expiresIn: 3600,
    });

    return { url: ufsUrl };
  }
}
