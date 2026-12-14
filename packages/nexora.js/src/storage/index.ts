import { genUploader } from 'uploadthing/client';
import type { FileRouter } from 'uploadthing/types';
import type { StorageObject } from '@nexora/types';

export interface StorageResult<T> {
  data: T | null;
  error: string | null;
}

async function apiFetch<T>(
  url: string,
  apiKey: string,
  init?: RequestInit,
): Promise<StorageResult<T>> {
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    });

    if (!res.ok) {
      const error = (await res.json().catch(() => ({}))) as {
        message?: string;
      };
      return { data: null, error: error.message ?? `HTTP error: ${res.status}` };
    }

    const data = (await res.json()) as T;
    return { data, error: null };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Network error occurred';
    return { data: null, error: message };
  }
}

export class StorageBucket {
  constructor(
    private projectUrl: string,
    private apiKey: string,
    private bucketName: string,
  ) {}

  private bucketBase(): string {
    return `${this.projectUrl}/storage/buckets/${encodeURIComponent(this.bucketName)}`;
  }

  private objectUrl(objectId: string): string {
    return `${this.projectUrl}/storage/objects/${encodeURIComponent(objectId)}`;
  }

  async list(): Promise<StorageResult<StorageObject[]>> {
    return apiFetch<StorageObject[]>(`${this.bucketBase()}/objects`, this.apiKey);
  }

  /** Uploads through UploadThing, then records the file in the bucket. Needs the service role key. */
  async upload(file: File): Promise<StorageResult<StorageObject>> {
    try {
      const { uploadFiles } = genUploader<FileRouter>({
        url: `${this.bucketBase()}/upload`,
        package: 'nexora-js',
      });

      const uploaded = await uploadFiles('bucketUploader', {
        files: [file],
        headers: { Authorization: `Bearer ${this.apiKey}` },
      });

      const utFile = uploaded[0];
      if (!utFile) {
        return { data: null, error: 'Upload returned no files' };
      }

      return apiFetch<StorageObject>(`${this.bucketBase()}/objects`, this.apiKey, {
        method: 'POST',
        body: JSON.stringify({
          name: utFile.name,
          size: utFile.size,
          type: utFile.type || 'application/octet-stream',
          utKey: utFile.key,
          url: utFile.ufsUrl,
        }),
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Upload failed';
      return { data: null, error: message };
    }
  }

  async remove(objectId: string): Promise<StorageResult<{ message: string }>> {
    return apiFetch<{ message: string }>(this.objectUrl(objectId), this.apiKey, {
      method: 'DELETE',
    });
  }

  async getSignedUrl(objectId: string): Promise<StorageResult<{ url: string }>> {
    return apiFetch<{ url: string }>(
      `${this.objectUrl(objectId)}/signed-url`,
      this.apiKey,
    );
  }
}

export class NexoraStorage {
  constructor(
    private projectUrl: string,
    private apiKey: string,
  ) {}

  from(bucketName: string): StorageBucket {
    return new StorageBucket(this.projectUrl, this.apiKey, bucketName);
  }
}
