import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { endSession, requireUser, SESSION_COOKIE, startSession, toSessionUser } from "../auth.js";
import { query, queryOne } from "../db.js";
import { HttpError, parse } from "../http.js";

export const authRouter = Router();

/** Nomor WhatsApp disimpan sebagai angka saja, diawali 08. */
export function normalizePhone(raw: string) {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("62")) digits = "0" + digits.slice(2);
  return digits;
}

authRouter.get("/me", (req, res) => {
  res.json({ user: req.user ?? null });
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Isi email atau nomor WhatsApp."),
  password: z.string().min(1, "Isi kata sandi."),
  remember: z.boolean().optional().default(true),
});

authRouter.post("/auth/login", async (req, res) => {
  const body = parse(loginSchema, req.body);
  const id = body.identifier.toLowerCase();
  const row = await queryOne("SELECT * FROM users WHERE email = ? OR phone = ? LIMIT 1", [id, normalizePhone(id) || "-"]);
  if (!row || !(await bcrypt.compare(body.password, row.password_hash))) {
    throw new HttpError(401, "Email, nomor WhatsApp, atau kata sandi salah.");
  }
  await startSession(res, row.id, body.remember);
  res.json({ user: toSessionUser(row) });
});

const registerSchema = z.object({
  accountType: z.enum(["lab", "klinik"], { message: "Pilih jenis usaha." }),
  orgName: z.string().trim().min(3, "Nama lab atau klinik minimal 3 huruf.").max(120),
  picName: z.string().trim().min(3, "Nama penanggung jawab minimal 3 huruf.").max(120),
  phone: z.string().trim().transform(normalizePhone).pipe(z.string().regex(/^08\d{8,12}$/, "Nomor WhatsApp tidak valid.")),
  email: z.string().trim().toLowerCase().pipe(z.email("Email tidak valid.")),
  cityZone: z.string().trim().min(3, "Pilih kota dan zona ongkir."),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter.")
    .regex(/[A-Za-z]/, "Kata sandi harus ada hurufnya.")
    .regex(/\d/, "Kata sandi harus ada angkanya."),
  agree: z.literal(true, { message: "Setujui syarat pembelian dulu." }),
});

authRouter.post("/auth/register", async (req, res) => {
  const body = parse(registerSchema, req.body);
  const dupe = await queryOne<{ email: string; phone: string }>(
    "SELECT email, phone FROM users WHERE email = ? OR phone = ? LIMIT 1",
    [body.email, body.phone],
  );
  if (dupe) {
    throw new HttpError(409, dupe.email === body.email ? "Email ini sudah terdaftar." : "Nomor WhatsApp ini sudah terdaftar.");
  }
  const hash = await bcrypt.hash(body.password, 10);
  const result: any = await query(
    `INSERT INTO users (account_type, org_name, pic_name, phone, email, city_zone, password_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [body.accountType, body.orgName, body.picName, body.phone, body.email, body.cityZone, hash],
  );
  const row = await queryOne("SELECT * FROM users WHERE id = ?", [result.insertId]);
  res.status(201).json({ user: toSessionUser(row!) });
});

authRouter.post("/auth/logout", async (req, res) => {
  await endSession(req, res);
  res.json({ ok: true });
});

/** Ringkasan akun untuk header: jumlah barang di keranjang. */
authRouter.get("/me/summary", requireUser, async (req, res) => {
  const row = await queryOne<{ n: number }>("SELECT COUNT(*) AS n FROM cart_items WHERE user_id = ?", [req.user!.id]);
  res.json({ cartCount: Number(row?.n ?? 0) });
});

const profileSchema = z.object({
  accountType: z.enum(["lab", "klinik"], { message: "Pilih jenis usaha." }),
  orgName: z.string().trim().min(3, "Nama lab atau klinik minimal 3 huruf.").max(120),
  picName: z.string().trim().min(3, "Nama penanggung jawab minimal 3 huruf.").max(120),
  phone: z.string().trim().transform(normalizePhone).pipe(z.string().regex(/^08\d{8,12}$/, "Nomor WhatsApp tidak valid.")),
  email: z.string().trim().toLowerCase().pipe(z.email("Email tidak valid.")),
  cityZone: z.string().trim().min(3, "Pilih kota dan zona ongkir."),
  address: z.string().trim().max(255).optional().default(""),
});

/** Ubah profil akun sendiri. */
authRouter.patch("/me", requireUser, async (req, res) => {
  const body = parse(profileSchema, req.body);
  const me = req.user!;
  const dupe = await queryOne<{ email: string }>(
    "SELECT email FROM users WHERE (email = ? OR phone = ?) AND id <> ? LIMIT 1",
    [body.email, body.phone, me.id],
  );
  if (dupe) {
    throw new HttpError(409, dupe.email === body.email ? "Email ini sudah dipakai akun lain." : "Nomor WhatsApp ini sudah dipakai akun lain.");
  }
  await query(
    `UPDATE users SET account_type = ?, org_name = ?, pic_name = ?, phone = ?, email = ?, city_zone = ?, address = ? WHERE id = ?`,
    [body.accountType, body.orgName, body.picName, body.phone, body.email, body.cityZone, body.address || null, me.id],
  );
  const row = await queryOne("SELECT * FROM users WHERE id = ?", [me.id]);
  res.json({ user: toSessionUser(row!) });
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, "Isi kata sandi saat ini."),
  newPassword: z
    .string()
    .min(8, "Kata sandi baru minimal 8 karakter.")
    .regex(/[A-Za-z]/, "Kata sandi baru harus ada hurufnya.")
    .regex(/\d/, "Kata sandi baru harus ada angkanya."),
});

/** Ganti kata sandi. Sesi lain milik akun ini ikut dikeluarkan. */
authRouter.post("/me/password", requireUser, async (req, res) => {
  const body = parse(passwordSchema, req.body);
  const row = await queryOne<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", [req.user!.id]);
  if (!row || !(await bcrypt.compare(body.currentPassword, row.password_hash))) {
    throw new HttpError(400, "Kata sandi saat ini salah.");
  }
  if (body.currentPassword === body.newPassword) throw new HttpError(400, "Kata sandi baru harus berbeda.");
  await query("UPDATE users SET password_hash = ? WHERE id = ?", [await bcrypt.hash(body.newPassword, 10), req.user!.id]);
  await query("DELETE FROM sessions WHERE user_id = ? AND token <> ?", [req.user!.id, req.cookies?.[SESSION_COOKIE] ?? ""]);
  res.json({ ok: true });
});

/** Statistik singkat untuk halaman Akun. */
authRouter.get("/me/stats", requireUser, async (req, res) => {
  const r = await queryOne(
    `SELECT COUNT(*) AS orders, COALESCE(SUM(total), 0) AS spent, COALESCE(SUM(discount), 0) AS saved, MIN(created_at) AS first_at
     FROM orders WHERE user_id = ? AND status <> 'dibatalkan'`,
    [req.user!.id],
  );
  const joined = await queryOne<{ created_at: Date }>("SELECT created_at FROM users WHERE id = ?", [req.user!.id]);
  res.json({
    orders: Number(r?.orders ?? 0),
    spent: Number(r?.spent ?? 0),
    saved: Number(r?.saved ?? 0),
    memberSince: joined ? new Date(joined.created_at).toISOString() : null,
    firstOrderAt: r?.first_at ? new Date(r.first_at).toISOString() : null,
  });
});
