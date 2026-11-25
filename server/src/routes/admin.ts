import { Router } from "express";
import { z } from "zod";
import { requireGudang } from "../auth.js";
import { query, queryOne, transaction, type Row } from "../db.js";
import { HttpError, notFound, parse } from "../http.js";
import { iso, PRODUCT_COLUMNS, toProduct } from "../mappers.js";
import { cancelOrder } from "./orders.js";

/** Panel gudang (admin toko): proses pesanan, ubah stok, dan tampilkan ulasan. */
export const adminRouter = Router();
adminRouter.use("/admin", requireGudang);

adminRouter.get("/admin/orders", async (req, res) => {
  const status = typeof req.query.status === "string" ? req.query.status : "";
  const valid = ["diproses", "dikirim", "selesai", "dibatalkan"];
  const rows = await query(
    `SELECT o.*, u.org_name FROM orders o JOIN users u ON u.id = o.user_id
     ${valid.includes(status) ? "WHERE o.status = ?" : ""}
     ORDER BY FIELD(o.status, 'diproses', 'dikirim', 'selesai', 'dibatalkan'), o.created_at DESC LIMIT 100`,
    valid.includes(status) ? [status] : [],
  );
  const counts = await query("SELECT status, COUNT(*) AS n FROM orders GROUP BY status");
  res.json({
    counts: Object.fromEntries(counts.map((c) => [c.status, Number(c.n)])),
    orders: rows.map((o) => ({
      id: o.id,
      invoiceNo: o.invoice_no,
      orgName: o.org_name,
      recipientName: o.recipient_name,
      cityZone: o.city_zone,
      status: o.status,
      total: o.total,
      itemCount: o.item_count,
      shippingName: o.shipping_name,
      resi: o.resi,
      createdAt: iso(o.created_at),
      shippedAt: iso(o.shipped_at),
      deliveredAt: iso(o.delivered_at),
      cancelledAt: iso(o.cancelled_at),
      cancelledBy: o.cancelled_by,
      cancelReason: o.cancel_reason,
    })),
  });
});

const NEXT: Record<string, string[]> = {
  diproses: ["dikirim", "dibatalkan"],
  dikirim: ["selesai"],
  selesai: [],
  dibatalkan: [],
};

const statusSchema = z.object({
  status: z.enum(["dikirim", "selesai", "dibatalkan"]),
  reason: z.string().trim().max(200).optional(),
});

/** Ubah status pesanan. Pembatalan mengembalikan stok. */
adminRouter.patch("/admin/orders/:id", async (req, res) => {
  const { status, reason } = parse(statusSchema, req.body);
  const id = Number(req.params.id);
  if (status === "dibatalkan") {
    await transaction((conn) => cancelOrder(conn, id, "gudang", reason || "Dibatalkan oleh gudang"));
    res.json({ ok: true });
    return;
  }
  await transaction(async (conn) => {
    const [rows] = await conn.query("SELECT * FROM orders WHERE id = ? FOR UPDATE", [id]);
    const o = (rows as Row[])[0];
    if (!o) throw notFound("Pesanan tidak ditemukan.");
    if (!NEXT[o.status].includes(status)) throw new HttpError(400, `Pesanan ${o.status} tidak bisa diubah menjadi ${status}.`);
    if (status === "dikirim") {
      const resi = o.shipping_code === "instan" ? null : `JNE REG 0012 ${String(Math.floor(Math.random() * 1e8)).padStart(8, "0").replace(/(\d{4})(\d{4})/, "$1 $2")}`;
      await conn.query("UPDATE orders SET status = 'dikirim', shipped_at = NOW(), resi = ? WHERE id = ?", [resi, id]);
    } else if (status === "selesai") {
      await conn.query("UPDATE orders SET status = 'selesai', delivered_at = NOW(), received_by = recipient_name WHERE id = ?", [id]);
    }
  });
  res.json({ ok: true });
});

adminRouter.get("/admin/products", async (_req, res) => {
  const rows = await query(
    `SELECT ${PRODUCT_COLUMNS}, (SELECT COUNT(*) FROM stock_alerts a WHERE a.product_id = p.id) AS alert_count
     FROM products p JOIN categories c ON c.id = p.category_id ORDER BY c.sort_order, p.name`,
  );
  res.json({ products: rows.map((r) => ({ ...toProduct(r), alertCount: Number(r.alert_count) })) });
});

const productSchema = z.object({
  stock: z.number().int().min(0).max(100000).optional(),
  price: z.number().int().min(0).optional(),
  restockDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  isActive: z.boolean().optional(),
});

adminRouter.patch("/admin/products/:id", async (req, res) => {
  const body = parse(productSchema, req.body);
  const id = Number(req.params.id);
  const p = await queryOne("SELECT id FROM products WHERE id = ?", [id]);
  if (!p) throw notFound("Produk tidak ditemukan.");
  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.stock !== undefined) { sets.push("stock = ?"); params.push(body.stock); }
  if (body.price !== undefined) { sets.push("price = ?"); params.push(body.price); }
  if (body.restockDate !== undefined) { sets.push("restock_date = ?"); params.push(body.restockDate); }
  if (body.isActive !== undefined) { sets.push("is_active = ?"); params.push(body.isActive ? 1 : 0); }
  if (body.stock !== undefined && body.stock > 0) sets.push("restock_date = NULL");
  if (sets.length) await query(`UPDATE products SET ${sets.join(", ")} WHERE id = ?`, [...params, id]);
  res.json({ ok: true });
});

adminRouter.get("/admin/reviews", async (_req, res) => {
  const rows = await query(
    `SELECT r.id, r.rating, r.body, r.status, r.created_at, u.org_name, p.short_name, p.code
     FROM reviews r JOIN users u ON u.id = r.user_id JOIN products p ON p.id = r.product_id
     ORDER BY r.status = 'menunggu' DESC, r.created_at DESC LIMIT 100`,
  );
  const photos = rows.length
    ? await query(`SELECT review_id, path FROM review_photos WHERE review_id IN (${rows.map(() => "?").join(",")}) ORDER BY sort_order`, rows.map((r) => r.id))
    : [];
  res.json({
    reviews: rows.map((r) => ({
      id: r.id, rating: r.rating, body: r.body, status: r.status, createdAt: iso(r.created_at),
      author: r.org_name, productName: r.short_name, productCode: r.code,
      photos: photos.filter((p) => p.review_id === r.id).map((p) => p.path),
    })),
  });
});

adminRouter.patch("/admin/reviews/:id", async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(["tampil", "menunggu"]) }), req.body);
  await query("UPDATE reviews SET status = ? WHERE id = ?", [status, Number(req.params.id)]);
  res.json({ ok: true });
});
