import { v2 as cloudinary, UploadApiErrorResponse, UploadApiResponse } from 'cloudinary';
import { env } from '../config/env';

cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
});

export async function uploadImageBuffer(buffer: Buffer, folder: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, transformation: [{ width: 400, crop: 'limit' }] },
      (error: UploadApiErrorResponse | undefined, result: UploadApiResponse | undefined) => {
        if (error || !result) {
          const msg = error?.message ?? 'Upload failed';
          console.error('[Cloudinary]', error);
          reject(new Error(msg));
        } else {
          resolve(result.secure_url);
        }
      },
    );
    stream.end(buffer);
  });
}

export type WorkAssetStorageMetadata = {
  publicId: string;
  resourceType: string;
  format: string | null;
};

export async function uploadWorkAssetBuffer(buffer: Buffer, folder: string): Promise<WorkAssetStorageMetadata> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'auto',
        type: 'authenticated',
        use_filename: true,
        unique_filename: true,
      },
      (error: UploadApiErrorResponse | undefined, result: UploadApiResponse | undefined) => {
        if (error || !result) {
          const msg = error?.message ?? 'Upload failed';
          console.error('[Cloudinary work asset]', error);
          reject(new Error(msg));
        } else {
          resolve({ publicId: result.public_id, resourceType: result.resource_type, format: result.format ?? null });
        }
      },
    );
    stream.end(buffer);
  });
}

export async function destroyWorkAsset(asset: Pick<WorkAssetStorageMetadata, 'publicId' | 'resourceType'>): Promise<void> {
  await cloudinary.uploader.destroy(asset.publicId, { resource_type: asset.resourceType, type: 'authenticated', invalidate: true });
}

export function getWorkAssetUrl(asset: WorkAssetStorageMetadata): string {
  return cloudinary.utils.private_download_url(asset.publicId, asset.format ?? 'bin', {
    resource_type: asset.resourceType,
    type: 'authenticated',
    expires_at: Math.floor(Date.now() / 1000) + 600,
    attachment: false,
  });
}
