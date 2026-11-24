import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { query, queryOne, transaction } from "../db.js";
import { HttpError, notFound, parse } from "../http.js";
import { iso } from "../mappers.js";

export const UPLOAD_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../uploads");
const REVIEW_DIR = path.join(UPLOAD_DIR, "reviews");
fs.mkdirSync(REVIEW_DIR, { recursive: true });

const EXT: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };

const upload = multer({
  storage: multer.diskStorage({
    destination: REVIEW_DIR,
    filename: (_req, file, cb) => cb(null, crypto.randomBytes(12).toString("hex") + (EXT[file.mimetype] ?? ".jpg")),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, cb) => {
    if (EXT[file.mimetype]) cb(null, true);
    else cb(new HttpError(400, "Foto harus JPG, PNG, atau WEBP."));
  },
});

export const reviewsRouter = Router();
reviewsRouter.use("/reviews", requireUser);

const TAGS = ["Sesuai deskripsi", "Kemasan aman", "Tiba tepat waktu", "Harga sepadan"] as const;

const reviewSchema = z.object({
  orderId: z.coerce.number().int().positive(),
  productId: z.coerce.number().int().positive(),
  rating: z.coerce.number().int().min(1, "Beri rating 1 sampai 5 bintang.").max(5),
  body: z.string().trim().max(500, "Cerita maksimal 500 karakter.").optional().default(""),
  tags: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]))
    .pipe(z.array(z.enum(TAGS))),
});

function removeFiles(files: Express.Multer.File[] | undefined) {
  for (const f of files ?? []) fs.rm(f.path, { force: true }, () => {});
}

reviewsRouter.post("/reviews", upload.array("photos", 5), async (req, res) => {
  const files = req.files as Express.Multer.File[] | undefined;
  try {
    const body = parse(reviewSchema, req.body);
    if (!files?.length) throw new HttpError(400, "Unggah minimal 1 foto produk.");

    const order = await queryOne(
      "SELECT id, status FROM orders WHERE id = ? AND user_id = ?",
      [body.orderId, req.user!.id],
    );
    if (!order) throw notFound("Pesanan tidak ditemukan.");
    if (order.status !== "selesai") throw new HttpError(400, "Ulasan bisa ditulis setelah pesanan diterima.");
    const item = await queryOne("SELECT 1 FROM order_items WHERE order_id = ? AND product_id = ?", [body.orderId, body.productId]);
    if (!item) throw new HttpError(400, "Produk ini tidak ada di pesanan tersebut.");

    const id = await transaction(async (conn) => {
      const [dupe] = await conn.query("SELECT id FROM reviews WHERE order_id = ? AND product_id = ? FOR UPDATE", [body.orderId, body.productId]);
      if ((dupe as any[]).length) throw new HttpError(409, "Produk ini sudah diulas untuk pesanan ini.");
      const [ins] = await conn.query(
        "INSERT INTO reviews (order_id, product_id, user_id, rating, body, tags) VALUES (?, ?, ?, ?, ?, ?)",
        [body.orderId, body.productId, req.user!.id, body.rating, body.body, JSON.stringify(body.tags)],
      );
      const reviewId = (ins as any).insertId as number;
      let i = 0;
      for (const f of files) {
        await conn.query("INSERT INTO review_photos (review_id, path, sort_order) VALUES (?, ?, ?)", [
          reviewId,
          `/uploads/reviews/${f.filename}`,
          i++,
        ]);
      }
      return reviewId;
    });
    res.status(201).json({ review: await loadReview(req.user!.id, id) });
  } catch (err) {
    removeFiles(files);
    throw err;
  }
});

async function loadReview(userId: number, id: number) {
  const r = await queryOne(
    `SELECT r.*, o.invoice_no, u.org_name, p.code, p.name AS product_name, p.short_name, p.brand, p.photo, p.photo_zoom, p.photo_x, p.photo_y
     FROM reviews r JOIN orders o ON o.id = r.order_id JOIN users u ON u.id = r.user_id JOIN products p ON p.id = r.product_id
     WHERE r.id = ? AND r.user_id = ?`,
    [id, userId],
  );
  if (!r) throw notFound("Ulasan tidak ditemukan.");
  const photos = await query("SELECT path FROM review_photos WHERE review_id = ? ORDER BY sort_order", [id]);
  const pending = await queryOne<{ n: number }>(
    `SELECT COUNT(*) AS n FROM order_items oi
     LEFT JOIN reviews rv ON rv.order_id = oi.order_id AND rv.product_id = oi.product_id
     WHERE oi.order_id = ? AND rv.id IS NULL`,
    [r.order_id],
  );
  return {
    id: r.id as number,
    orderId: r.order_id as number,
    invoiceNo: r.invoice_no as string,
    rating: r.rating as number,
    body: r.body as string,
    tags: r.tags as string[],
    status: r.status as "menunggu" | "tampil",
    createdAt: iso(r.created_at),
    author: r.org_name as string,
    product: {
      id: r.product_id as number,
      code: r.code as string,
      name: r.product_name as string,
      shortName: r.short_name as string,
      brand: r.brand as string,
      photo: { src: r.photo as string, zoom: Number(r.photo_zoom), x: Number(r.photo_x), y: Number(r.photo_y) },
    },
    photos: photos.map((p) => p.path as string),
    remainingInOrder: Number(pending?.n ?? 0),
  };
}

reviewsRouter.get("/reviews/:id", async (req, res) => {
  res.json({ review: await loadReview(req.user!.id, Number(req.params.id)) });
});
