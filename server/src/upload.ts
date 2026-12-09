import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import multer from "multer";
import { HttpError } from "./http.js";

/**
 * Folder foto unggahan, disajikan di /uploads.
 * Lokal: server/uploads. Di hosting: UPLOAD_DIR, atau <volume>/uploads bila ada volume Railway
 * (RAILWAY_VOLUME_MOUNT_PATH), supaya foto tidak hilang saat deploy ulang.
 */
export const UPLOAD_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : process.env.RAILWAY_VOLUME_MOUNT_PATH
    ? path.join(process.env.RAILWAY_VOLUME_MOUNT_PATH, "uploads")
    : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../uploads");

const EXT: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };

/** Multer untuk foto: JPG/PNG/WEBP, maksimal 5 MB per file, disimpan di uploads/<folder>/ dengan nama acak. */
export function photoUpload(folder: "reviews" | "products" | "categories", maxFiles = 1) {
  const dir = path.join(UPLOAD_DIR, folder);
  fs.mkdirSync(dir, { recursive: true });
  return multer({
    storage: multer.diskStorage({
      destination: dir,
      filename: (_req, file, cb) => cb(null, crypto.randomBytes(12).toString("hex") + (EXT[file.mimetype] ?? ".jpg")),
    }),
    limits: { fileSize: 5 * 1024 * 1024, files: maxFiles },
    fileFilter: (_req, file, cb) => {
      if (EXT[file.mimetype]) cb(null, true);
      else cb(new HttpError(400, "Foto harus JPG, PNG, atau WEBP."));
    },
  });
}

/** Path publik untuk file yang baru diunggah. */
export const publicPath = (folder: string, file: Express.Multer.File) => `/uploads/${folder}/${file.filename}`;

/** Hapus file unggahan (abaikan bila tidak ada). Hanya untuk path /uploads/..., bukan foto bawaan /img/. */
export function removeUpload(publicUrl: string | null | undefined) {
  if (!publicUrl || !publicUrl.startsWith("/uploads/")) return;
  const full = path.resolve(UPLOAD_DIR, "." + publicUrl.slice("/uploads".length));
  if (!full.startsWith(UPLOAD_DIR)) return;
  fs.rm(full, { force: true }, () => {});
}

export function removeFiles(files: Express.Multer.File[] | Express.Multer.File | undefined) {
  const list = Array.isArray(files) ? files : files ? [files] : [];
  for (const f of list) fs.rm(f.path, { force: true }, () => {});
}
