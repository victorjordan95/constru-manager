import type { Request } from 'express'
import type multer from 'multer'

/**
 * Erro de upload com código estável da API (ex.: FILE_UPLOAD_LIMIT, FILE_TYPE_INVALID).
 * O middleware de rota converte em `400 { error: code, code }`.
 */
export class UploadRejectedError extends Error {
  constructor(public readonly code: string) {
    super(code)
    this.name = 'UploadRejectedError'
  }
}

// Bytes já guardados em memória por requisição, somando todos os arquivos dela.
const bytesByRequest = new WeakMap<Request, number>()

/**
 * Igual ao `multer.memoryStorage()` (entrega `file.buffer`), mas com teto de bytes
 * somando todos os arquivos da mesma requisição. Ao passar do teto, descarta o que
 * já leu, para de guardar o resto e aborta com FILE_UPLOAD_LIMIT. O limite por
 * arquivo (`limits.fileSize`) continua sendo aplicado pelo próprio multer.
 */
export function boundedMemoryStorage(maxTotalBytes: number): multer.StorageEngine {
  return {
    _handleFile(req, file, cb) {
      const chunks: Buffer[] = []
      let size = 0
      let overLimit = false
      let settled = false
      const settle = (error: Error | null, info?: Partial<Express.Multer.File>) => {
        if (settled) return
        settled = true
        cb(error, info)
      }

      file.stream.on('data', (chunk: Buffer) => {
        if (overLimit) return
        const total = (bytesByRequest.get(req) ?? 0) + chunk.length
        bytesByRequest.set(req, total)
        if (total > maxTotalBytes) {
          // Solta o que já leu e só descarta o resto. O erro sai no fim deste arquivo,
          // para que o limite por arquivo do multer (FILE_TOO_LARGE) tenha prioridade.
          overLimit = true
          chunks.length = 0
          return
        }
        size += chunk.length
        chunks.push(chunk)
      })
      file.stream.on('error', (error: Error) => settle(error))
      file.stream.on('end', () => {
        if (overLimit) settle(new UploadRejectedError('FILE_UPLOAD_LIMIT'))
        else settle(null, { buffer: Buffer.concat(chunks, size), size })
      })
    },
    _removeFile(_req, file, cb) {
      delete (file as Partial<Express.Multer.File>).buffer
      cb(null)
    },
  }
}

/** Rejeita o arquivo pelo tipo declarado antes de ler qualquer byte dele. */
export function mimeTypeFilter(allowed: ReadonlySet<string>, errorCode: string) {
  return (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    if (allowed.has(file.mimetype)) cb(null, true)
    else cb(new UploadRejectedError(errorCode))
  }
}
