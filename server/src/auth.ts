import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { query, queryOne } from "./db.js";
import { HttpError } from "./http.js";

export const SESSION_COOKIE = "ds_session";
const DAY = 24 * 60 * 60 * 1000;

export interface SessionUser {
  id: number;
  accountType: "lab" | "klinik";
  orgName: string;
  picName: string;
  phone: string;
  email: string;
  cityZone: string;
  address: string | null;
  isSubscriber: boolean;
  role: "pelanggan" | "gudang";
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: SessionUser;
    }
  }
}

export function toSessionUser(r: Record<string, any>): SessionUser {
  return {
    id: r.id,
    accountType: r.account_type,
    orgName: r.org_name,
    picName: r.pic_name,
    phone: r.phone,
    email: r.email,
    cityZone: r.city_zone,
    address: r.address,
    isSubscriber: !!r.is_subscriber,
    role: r.role,
  };
}

/** Buat sesi baru dan pasang cookie httpOnly. */
export async function startSession(res: Response, userId: number, remember: boolean) {
  const token = crypto.randomBytes(32).toString("hex");
  const ttl = remember ? 30 * DAY : DAY;
  await query("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)", [
    token,
    userId,
    new Date(Date.now() + ttl),
  ]);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: false, // aplikasi lokal tanpa HTTPS
    maxAge: remember ? ttl : undefined,
    path: "/",
  });
}

export async function endSession(req: Request, res: Response) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) await query("DELETE FROM sessions WHERE token = ?", [token]);
  res.clearCookie(SESSION_COOKIE, { path: "/" });
}

/** Middleware: baca cookie sesi dan isi req.user bila valid. */
export async function loadUser(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[SESSION_COOKIE];
    if (token && /^[a-f0-9]{64}$/.test(token)) {
      const row = await queryOne(
        `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token = ? AND s.expires_at > NOW()`,
        [token],
      );
      if (row) req.user = toSessionUser(row);
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function requireUser(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new HttpError(401, "Silakan masuk dulu."));
  next();
}

export function requireGudang(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(new HttpError(401, "Silakan masuk dulu."));
  if (req.user.role !== "gudang") return next(new HttpError(403, "Halaman ini khusus tim gudang."));
  next();
}
