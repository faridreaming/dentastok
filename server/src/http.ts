import type { NextFunction, Request, Response } from "express";
import { ZodError, type ZodType } from "zod";

/** Error dengan status HTTP dan pesan yang aman ditampilkan ke pengguna. */
export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

export const badRequest = (msg: string, details?: unknown) => new HttpError(400, msg, details);
export const notFound = (msg = "Data tidak ditemukan.") => new HttpError(404, msg);

/** Validasi body/query dengan zod, lempar 400 berisi pesan pertama yang mudah dibaca. */
export function parse<T>(schema: ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    const first = result.error.issues[0];
    throw badRequest(first?.message || "Data tidak valid.", result.error.issues);
  }
  return result.data;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, details: err.details });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({ error: err.issues[0]?.message || "Data tidak valid." });
    return;
  }
  const e = err as { code?: string; message?: string };
  if (e?.code === "LIMIT_FILE_SIZE") {
    res.status(400).json({ error: "Ukuran foto maksimal 5 MB." });
    return;
  }
  if (e?.code === "ECONNREFUSED" || e?.code === "ER_ACCESS_DENIED_ERROR" || e?.code === "ER_BAD_DB_ERROR") {
    console.error("Tidak bisa terhubung ke MySQL:", e.message);
    res.status(503).json({ error: "Database belum siap. Cek MySQL dan file server/.env." });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Terjadi kesalahan di server." });
}
