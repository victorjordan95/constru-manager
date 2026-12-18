import express from 'express'
import multer from 'multer'
import request from 'supertest'
import { boundedMemoryStorage, mimeTypeFilter, UploadRejectedError } from './bounded-memory-storage'

function buildApp(maxTotalBytes: number, onStore?: () => void) {
  const storage = boundedMemoryStorage(maxTotalBytes)
  const handleFile = storage._handleFile.bind(storage)
  storage._handleFile = (req, file, cb) => {
    onStore?.()
    handleFile(req, file, cb)
  }
  const upload = multer({
    storage,
    fileFilter: mimeTypeFilter(new Set(['image/png']), 'INVALID_PHOTO'),
    limits: { fileSize: 1024, files: 5 },
  }).array('photos', 5)
  const app = express()
  app.post('/upload', (req, res) => upload(req, res, (error) => {
    if (error instanceof UploadRejectedError) { res.status(400).json({ code: error.code }); return }
    if (error) { res.status(500).json({ code: 'UNEXPECTED' }); return }
    const files = (req.files as Express.Multer.File[]).map((file) => ({ size: file.size, length: file.buffer.length, first: file.buffer[0] }))
    res.json({ files })
  }))
  return app
}

describe('boundedMemoryStorage', () => {
  it('keeps each file buffer intact while the request stays under the total cap', async () => {
    const response = await request(buildApp(200))
      .post('/upload')
      .attach('photos', Buffer.alloc(90, 1), { filename: 'a.png', contentType: 'image/png' })
      .attach('photos', Buffer.alloc(90, 2), { filename: 'b.png', contentType: 'image/png' })

    expect(response.status).toBe(200)
    expect(response.body.files).toEqual([
      { size: 90, length: 90, first: 1 },
      { size: 90, length: 90, first: 2 },
    ])
  })

  it('rejects the request when the files together exceed the total cap', async () => {
    const response = await request(buildApp(200))
      .post('/upload')
      .attach('photos', Buffer.alloc(150), { filename: 'a.png', contentType: 'image/png' })
      .attach('photos', Buffer.alloc(150), { filename: 'b.png', contentType: 'image/png' })

    expect(response.status).toBe(400)
    expect(response.body.code).toBe('FILE_UPLOAD_LIMIT')
  })

  it('rejects a disallowed type before any byte of it is stored', async () => {
    const stored = jest.fn()
    const response = await request(buildApp(200, stored))
      .post('/upload')
      .attach('photos', Buffer.alloc(100), { filename: 'virus.exe', contentType: 'application/x-msdownload' })

    expect(response.status).toBe(400)
    expect(response.body.code).toBe('INVALID_PHOTO')
    expect(stored).not.toHaveBeenCalled()
  })
})
