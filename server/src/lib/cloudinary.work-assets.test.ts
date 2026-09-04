const uploadStream = { end: jest.fn() }
const uploadStreamFactory = jest.fn((_options: unknown, callback: (error?: Error, result?: unknown) => void) => {
  callback(undefined, { public_id: 'works/org/work/photo', resource_type: 'image', format: 'jpg' })
  return uploadStream
})
const privateDownloadUrl = jest.fn(() => 'https://api.cloudinary.test/download?signature=temporary')

jest.mock('cloudinary', () => ({
  v2: {
    config: jest.fn(),
    uploader: { upload_stream: uploadStreamFactory, destroy: jest.fn() },
    utils: { private_download_url: privateDownloadUrl },
  },
}))

import { getWorkAssetUrl, uploadWorkAssetBuffer } from './cloudinary'

describe('Cloudinary work assets', () => {
  it('uploads a work asset as an authenticated resource and returns storage metadata', async () => {
    const result = await uploadWorkAssetBuffer(Buffer.from('photo'), 'work-assets/org/work')

    expect(result).toEqual({ publicId: 'works/org/work/photo', resourceType: 'image', format: 'jpg' })
    expect(uploadStreamFactory).toHaveBeenCalledWith(expect.objectContaining({ type: 'authenticated', resource_type: 'auto' }), expect.any(Function))
    expect(uploadStream.end).toHaveBeenCalledWith(expect.any(Buffer))
  })

  it('creates an expiring signed URL for an authenticated asset', () => {
    const url = getWorkAssetUrl({ publicId: 'works/org/work/photo', resourceType: 'image', format: 'jpg' })

    expect(url).toBe('https://api.cloudinary.test/download?signature=temporary')
    expect(privateDownloadUrl).toHaveBeenCalledWith('works/org/work/photo', 'jpg', expect.objectContaining({ type: 'authenticated', resource_type: 'image', attachment: false, expires_at: expect.any(Number) }))
  })
})
