import { createUploadthing, type FileRouter } from 'uploadthing/express';
import type { FileRoute } from 'uploadthing/types';

const f = createUploadthing();

// UploadThing reads its token from the UPLOADTHING_TOKEN env variable.
// The explicit type is needed because `declaration: true` cannot name the
// inferred type from uploadthing's internal chunk files.
export const storageRouter: {
  bucketUploader: FileRoute<{
    input: undefined;
    output: null;
    errorShape: any;
  }>;
} = {
  bucketUploader: f({
    blob: {
      maxFileSize: '512MB',
      maxFileCount: 10,
    },
  }).onUploadComplete(({ file }) => {
    console.log('Upload complete for file:', file.name);
  }),
} satisfies FileRouter;

export type OurStorageRouter = typeof storageRouter;
