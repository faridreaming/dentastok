import { Router } from "express";
import { z } from "zod";
import { requireUser, type SessionUser } from "../auth.js";
import { query, queryOne } from "../db.js";
import { HttpError, notFound, parse } from "../http.js";
import { effectivePrice, PRODUCT_COLUMNS, toProduct } from "../mappers.js";

export const cartRouter = Router();
cartRouter.use("/cart", requireUser);

/** Isi keranjang dan ringkasannya. Ongkir di ringkasan memakai tarif reguler sebagai perkiraan. */
export async function loadCart(user: SessionUser) {
  const rows = await query(
    `SELECT ${PRODUCT_COLUMNS}, ci.qty
     FROM cart_items ci JOIN products p ON p.id = ci.product_id JOIN categories c ON c.id = p.category_id
     WHERE ci.user_id = ? ORDER BY ci.added_at, p.id`,
    [user.id],
  );
  const items = rows.map((r) => {
    const product = toProduct(r);
    const qty = Number(r.qty);
    const unitPrice = effectivePrice(product, user.isSubscriber);
    return { product, qty, lineTotal: product.price * qty, discount: (product.price - unitPrice) * qty };
  });
  const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
  const discount = items.reduce((s, i) => s + i.discount, 0);
  const reguler = await queryOne<{ cost: number }>("SELECT cost FROM shipping_methods WHERE code = 'reguler'");
  const shipping = items.length ? Number(reguler?.cost ?? 0) : 0;
  return {
    items,
    summary: {
      productCount: items.length,
      itemCount: items.reduce((s, i) => s + i.qty, 0),
      subtotal,
      discount,
      shipping,
      total: subtotal - discount + shipping,
      isSubscriber: user.isSubscriber,
    },
  };
}

cartRouter.get("/cart", async (req, res) => {
  res.json(await loadCart(req.user!));
});

const addSchema = z.object({
  productId: z.number().int().positive(),
  qty: z.number().int().min(1).max(999).optional().default(1),
});

cartRouter.post("/cart/items", async (req, res) => {
  const body = parse(addSchema, req.body);
  const p = await queryOne<{ stock: number; short_name: string; is_active: number }>(
    "SELECT stock, short_name, is_active FROM products WHERE id = ?",
    [body.productId],
  );
  if (!p) throw notFound("Produk tidak ditemukan.");
  if (!p.is_active) throw new HttpError(409, `${p.short_name} sudah tidak dijual.`);
  if (p.stock <= 0) throw new HttpError(409, `${p.short_name} sedang habis.`);
  const existing = await queryOne<{ qty: number }>("SELECT qty FROM cart_items WHERE user_id = ? AND product_id = ?", [
    req.user!.id,
    body.productId,
  ]);
  const want = (existing?.qty ?? 0) + body.qty;
  const qty = Math.min(want, p.stock);
  await query(
    `INSERT INTO cart_items (user_id, product_id, qty) VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE qty = VALUES(qty)`,
    [req.user!.id, body.productId, qty],
  );
  res.json({ ...(await loadCart(req.user!)), capped: qty < want, stock: p.stock });
});

const setSchema = z.object({ qty: z.number().int().min(0).max(999) });

cartRouter.patch("/cart/items/:productId", async (req, res) => {
  const { qty } = parse(setSchema, req.body);
  const productId = Number(req.params.productId);
  if (qty === 0) {
    await query("DELETE FROM cart_items WHERE user_id = ? AND product_id = ?", [req.user!.id, productId]);
  } else {
    const p = await queryOne<{ stock: number }>("SELECT stock FROM products WHERE id = ?", [productId]);
    if (!p) throw notFound("Produk tidak ditemukan.");
    await query("UPDATE cart_items SET qty = ? WHERE user_id = ? AND product_id = ?", [
      Math.min(qty, Math.max(p.stock, 1)),
      req.user!.id,
      productId,
    ]);
  }
  res.json(await loadCart(req.user!));
});

cartRouter.delete("/cart/items/:productId", async (req, res) => {
  await query("DELETE FROM cart_items WHERE user_id = ? AND product_id = ?", [req.user!.id, Number(req.params.productId)]);
  res.json(await loadCart(req.user!));
});
