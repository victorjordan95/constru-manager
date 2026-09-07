import ImageKit, { toFile } from '@imagekit/nodejs'
import { env } from '../config/env'
import {
  destroyWorkAsset as destroyCloudinaryWorkAsset,
  getWorkAssetUrl as getCloudinaryWorkAssetUrl,
  type WorkAssetStorageMetadata as CloudinaryWorkAssetStorageMetadata,
} from './cloudinary'

const imageKit = new ImageKit({ privateKey: env.IMAGEKIT_PRIVATE_KEY })

export type WorkAssetStorageMetadata = CloudinaryWorkAssetStorageMetadata

// URL assinada de uso imediato: os links duráveis passam pela rota pública /public/work-files.
const SIGNED_URL_TTL_SECONDS = 600

function safeFileName(originalName: string): string {
  const name = originalName.split(/[\\/]/).pop() ?? 'arquivo'
  const sanitized = name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.{2,}/g, '.')
  return sanitized.slice(0, 180) || 'arquivo'
}

export async function uploadWorkAssetBuffer(
  buffer: Buffer,
  folder: string,
  originalName = 'arquivo',
  mimeType = 'application/octet-stream',
): Promise<WorkAssetStorageMetadata> {
  const fileName = safeFileName(originalName)
  const result = await imageKit.files.upload({
    file: await toFile(buffer, fileName, { type: mimeType }),
    fileName,
    folder: `/${folder.replace(/^\/+/, '')}`,
    useUniqueFileName: true,
    isPrivateFile: true,
    responseFields: ['isPrivateFile'],
  })

  if (!result.fileId || !result.filePath || !result.url) {
    throw new Error('ImageKit did not return file metadata')
  }

  const uploadedUrl = new URL(result.url)
  const filePath = `/${result.filePath.replace(/^\/+/, '')}`
  const endpointPath = uploadedUrl.pathname.endsWith(filePath)
    ? uploadedUrl.pathname.slice(0, -filePath.length)
    : ''
  const urlEndpoint = `${uploadedUrl.origin}${endpointPath}`.replace(/\/$/, '')

  return {
    publicId: result.fileId,
    resourceType: 'imagekit',
    // For ImageKit this column stores the path and account endpoint needed for signed URLs.
    format: JSON.stringify({ filePath, urlEndpoint }),
  }
}

export async function destroyWorkAsset(asset: WorkAssetStorageMetadata): Promise<void> {
  if (asset.resourceType === 'imagekit') {
    await imageKit.files.delete(asset.publicId)
    return
  }
  await destroyCloudinaryWorkAsset(asset)
}

export function getWorkAssetUrl(asset: WorkAssetStorageMetadata): string {
  if (asset.resourceType === 'imagekit') {
    if (!asset.format) throw new Error('ImageKit file path is missing')
    let filePath = asset.format
    let urlEndpoint = env.IMAGEKIT_URL_ENDPOINT
    try {
      const metadata = JSON.parse(asset.format) as { filePath?: string; urlEndpoint?: string }
      filePath = metadata.filePath ?? filePath
      urlEndpoint = metadata.urlEndpoint ?? urlEndpoint
    } catch {
      // Assets created before endpoint metadata was persisted use the configured endpoint.
    }
    if (!urlEndpoint) throw new Error('ImageKit URL endpoint is not configured')
    return imageKit.helper.buildSrc({
      urlEndpoint,
      src: filePath,
      signed: true,
      expiresIn: SIGNED_URL_TTL_SECONDS,
    })
  }
  return getCloudinaryWorkAssetUrl(asset)
}
