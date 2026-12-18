import multer from "multer"
import path from "node:path"
import fs from "node:fs"
import { mkdirSync } from "node:fs"
import { randomUUID } from "node:crypto"
import type { IStorageProvider } from "@meridianjs/types"

/**
 * Multer instance for disk-based file uploads.
 * Files are stored in the given uploadDir.
 */
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"])
const IMAGE_EXT = /\.(png|jpe?g|gif|webp)$/i

/** Multer file filter: with imagesOnly, other files are dropped (req.file stays unset). */
function fileFilter(imagesOnly: boolean) {
  return (_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) =>
    cb(null, !imagesOnly || (IMAGE_TYPES.has(file.mimetype) && IMAGE_EXT.test(file.originalname)))
}

export function createUpload(uploadDir: string, imagesOnly = false) {
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname)
      const base = path.basename(file.originalname, ext)
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .slice(0, 80)
      cb(null, `${randomUUID()}-${base}${ext}`)
    },
  })

  return multer({ storage, limits: { fileSize: 50 * 1024 * 1024 }, fileFilter: fileFilter(imagesOnly) })
}

export interface UploadResult {
  url: string
  filename: string
  originalName: string
  mimetype: string
  size: number
}

/**
 * Handles file upload via S3 (if storageProvider is registered) or local disk.
 * Returns null if no file was included in the request (or, with imagesOnly, it was not an image).
 */
export async function processUpload(
  req: any,
  res: any,
  fieldName: string,
  subDir: string,
  { imagesOnly = false }: { imagesOnly?: boolean } = {},
): Promise<UploadResult | null> {
  let storageProvider: IStorageProvider | null = null
  try {
    storageProvider = req.scope.resolve("storageProvider") as IStorageProvider
  } catch {
    // storageProvider not registered — fall back to local disk
  }

  if (storageProvider) {
    const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 }, fileFilter: fileFilter(imagesOnly) })
    await new Promise<void>((resolve, reject) =>
      upload.single(fieldName)(req, res, (err: any) => (err ? reject(err) : resolve()))
    )
    if (!req.file) return null
    const { url, key } = await storageProvider.upload(req.file, subDir)
    return {
      url,
      filename: key,
      originalName: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
    }
  } else {
    const rootDir = req.scope.resolve("config")?.rootDir ?? process.cwd()
    const uploadDir = path.join(rootDir, "uploads", subDir)
    mkdirSync(uploadDir, { recursive: true })
    const upload = createUpload(uploadDir, imagesOnly)
    await new Promise<void>((resolve, reject) =>
      upload.single(fieldName)(req, res, (err: any) => (err ? reject(err) : resolve()))
    )
    if (!req.file) return null
    return {
      url: `/uploads/${subDir}/${req.file.filename}`,
      filename: req.file.filename,
      originalName: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
    }
  }
}

/**
 * Deletes a file by URL/key via S3 or local disk. Fire-and-forget safe (swallows errors).
 */
export async function deleteUpload(req: any, urlOrKey: string): Promise<void> {
  let storageProvider: IStorageProvider | null = null
  try {
    storageProvider = req.scope.resolve("storageProvider") as IStorageProvider
  } catch {
    // storageProvider not registered — fall back to local disk
  }

  if (storageProvider) {
    await storageProvider.delete(urlOrKey).catch(() => {})
  } else {
    const rootDir = req.scope.resolve("config")?.rootDir ?? process.cwd()
    const file = localUploadPath(rootDir, urlOrKey)
    if (file) fs.unlink(file, () => {})
  }
}

/** Absolute path of a local `/uploads/...` URL, or null if it would point outside the uploads folder. */
export function localUploadPath(rootDir: string, url: string): string | null {
  const uploads = path.resolve(rootDir, "uploads") + path.sep
  const file = path.resolve(rootDir, "." + path.sep + url)
  return file.startsWith(uploads) ? file : null
}
