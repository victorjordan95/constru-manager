const upload = jest.fn()
const remove = jest.fn()
const buildSrc = jest.fn(() => 'https://ik.imagekit.io/test-account/work-assets/photo.jpg?ik-t=temporary&ik-s=signature')
const toFile = jest.fn(async (buffer: Buffer, name: string) => ({ buffer, name }))

jest.mock('@imagekit/nodejs', () => ({
  __esModule: true,
  default: jest.fn(() => ({
    files: { upload, delete: remove },
    helper: { buildSrc },
  })),
  toFile,
}))

jest.mock('./cloudinary', () => ({
  destroyWorkAsset: jest.fn(),
  getWorkAssetUrl: jest.fn(),
}))

import { destroyWorkAsset, getWorkAssetUrl, uploadWorkAssetBuffer } from './work-assets'

describe('ImageKit work assets', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    upload.mockResolvedValue({ fileId: 'ik-file-1', filePath: '/work-assets/photo.jpg', url: 'https://ik.imagekit.io/test-account/work-assets/photo.jpg' })
  })

  it('uploads a private asset with the original filename and folder', async () => {
    const result = await uploadWorkAssetBuffer(Buffer.from('photo'), 'work-assets/org/work', 'vistoria da obra.jpg', 'image/jpeg')

    expect(result).toEqual({ publicId: 'ik-file-1', resourceType: 'imagekit', format: '{"filePath":"/work-assets/photo.jpg","urlEndpoint":"https://ik.imagekit.io/test-account"}' })
    expect(toFile).toHaveBeenCalledWith(expect.any(Buffer), 'vistoria_da_obra.jpg', { type: 'image/jpeg' })
    expect(upload).toHaveBeenCalledWith(expect.objectContaining({
      fileName: 'vistoria_da_obra.jpg',
      folder: '/work-assets/org/work',
      useUniqueFileName: true,
      isPrivateFile: true,
    }))
  })

  it('creates an expiring signed URL for ImageKit assets', () => {
    const url = getWorkAssetUrl({ publicId: 'ik-file-1', resourceType: 'imagekit', format: '{"filePath":"/work-assets/photo.jpg","urlEndpoint":"https://ik.imagekit.io/test-account"}' })

    expect(url).toContain('ik-s=signature')
    expect(buildSrc).toHaveBeenCalledWith(expect.objectContaining({
      urlEndpoint: 'https://ik.imagekit.io/test-account',
      src: '/work-assets/photo.jpg',
      signed: true,
      expiresIn: 600,
    }))
  })

  it('deletes ImageKit assets by file id', async () => {
    await destroyWorkAsset({ publicId: 'ik-file-1', resourceType: 'imagekit', format: '{"filePath":"/work-assets/photo.jpg","urlEndpoint":"https://ik.imagekit.io/test-account"}' })
    expect(remove).toHaveBeenCalledWith('ik-file-1')
  })
})
