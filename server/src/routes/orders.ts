import { Router } from "express";
import type { PoolConnection } from "mysql2/promise";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { query, queryOne, transaction, type Row } from "../db.js";
import { HttpError, notFound, parse } from "../http.js";
import { effectivePrice, iso } from "../mappers.js";
import { normalizePhone } from "./auth.js";

export const ordersRouter = Router();
ordersRouter.use("/orders", requireUser);

const checkoutSchema = z.object({
  orgName: z.string().trim().min(3, "Isi nama laboratorium.").max(120),
  recipientName: z.string().trim().min(3, "Isi nama penerima.").max(120),
  phone: z.string().trim().transform(normalizePhone).pipe(z.string().regex(/^08\d{8,12}$/, "Nomor WhatsApp tidak valid.")),
  cityZone: z.string().trim().min(3, "Pilih kota dan zona ongkir."),
  address: z.string().trim().min(10, "Alamat lengkap minimal 10 karakter.").max(255),
  saveAddress: z.boolean().optional().default(false),
  shippingCode: z.string().min(1, "Pilih metode pengiriman."),
  paymentMethod: z.enum(["va", "qris", "tempo"], { message: "Pilih metode pembayaran." }),
  paymentDetail: z.string().max(60).optional().default(""),
});

/** Nomor faktur berikutnya: INV/tahun/bulan/urutan (urutan berlanjut lintas bulan). */
async function nextInvoice(conn: PoolConnection) {
  const [rows] = await conn.query(
    "SELECT MAX(CAST(SUBSTRING_INDEX(invoice_no, '/', -1) AS UNSIGNED)) AS n FROM orders FOR UPDATE",
  );
  const n = Number((rows as Row[])[0]?.n ?? 0) + 1;
  const d = new Date();
  return `INV/${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(n).padStart(4, "0")}`;
}

/**
 * Checkout: satu transaksi.
 * Baris produk dikunci (FOR UPDATE) agar dua pembeli tidak bisa mengambil stok yang sama,
 * stok dikurangi, pesanan dibuat dengan status "diproses" (pembayaran disimulasikan langsung lunas),
 * lalu keranjang dikosongkan.
 */
ordersRouter.post("/orders", async (req, res) => {
  const body = parse(checkoutSchema, req.body);
  const user = req.user!;
  if (body.paymentMethod === "tempo" && !user.isSubscriber) {
    throw new HttpError(400, "Tempo 14 hari khusus lab langganan.");
  }

  const orderId = await transaction(async (conn) => {
    const [shipRows] = await conn.query("SELECT * FROM shipping_methods WHERE code = ?", [body.shippingCode]);
    const ship = (shipRows as Row[])[0];
    if (!ship) throw new HttpError(400, "Metode pengiriman tidak dikenal.");

    const [cartRows] = await conn.query(
      `SELECT p.id, p.code, p.name, p.short_name, p.unit, p.price, p.subscriber_price, p.stock, p.is_active, ci.qty
       FROM cart_items ci JOIN products p ON p.id = ci.product_id
       WHERE ci.user_id = ? ORDER BY p.id FOR UPDATE`,
      [user.id],
    );
    const items = cartRows as Row[];
    if (!items.length) throw new HttpError(400, "Keranjang masih kosong.");

    const gone = items.filter((i) => !i.is_active);
    if (gone.length) {
      throw new HttpError(409, `Sudah tidak dijual: ${gone.map((i) => i.short_name).join(", ")}. Hapus dari keranjang dulu.`);
    }
    const short = items.filter((i) => i.qty > i.stock);
    if (short.length) {
      throw new HttpError(
        409,
        `Stok tidak cukup: ${short.map((i) => `${i.short_name} (sisa ${i.stock})`).join(", ")}. Ubah jumlah di keranjang.`,
      );
    }

    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    const discount = items.reduce(
      (s, i) => s + (i.price - effectivePrice({ price: i.price, subscriberPrice: i.subscriber_price }, user.isSubscriber)) * i.qty,
      0,
    );
    const itemCount = items.reduce((s, i) => s + i.qty, 0);
    const total = subtotal - discount + Number(ship.cost);
    const invoice = await nextInvoice(conn);

    const [ins] = await conn.query(
      `INSERT INTO orders (invoice_no, user_id, status, recipient_name, phone, address, city_zone,
         shipping_code, shipping_name, shipping_eta, shipping_cost, payment_method, payment_detail,
         subtotal, discount, total, item_count, paid_at)
       VALUES (?, ?, 'diproses', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [
        invoice, user.id, body.recipientName, body.phone, body.address, body.cityZone,
        ship.code, ship.name, ship.eta, ship.cost, body.paymentMethod, body.paymentDetail,
        subtotal, discount, total, itemCount,
      ],
    );
    const id = (ins as any).insertId as number;

    for (const i of items) {
      await conn.query(
        `INSERT INTO order_items (order_id, product_id, product_code, product_name, short_name, unit, price, qty)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, i.id, i.code, i.name, i.short_name, i.unit, i.price, i.qty],
      );
      await conn.query("UPDATE products SET stock = stock - ?, popularity = popularity + ? WHERE id = ?", [i.qty, i.qty, i.id]);
    }
    await conn.query("DELETE FROM cart_items WHERE user_id = ?", [user.id]);
    if (body.saveAddress) {
      await conn.query("UPDATE users SET address = ?, city_zone = ? WHERE id = ?", [body.address, body.cityZone, user.id]);
    }
    return id;
  });

  res.status(201).json({ order: await loadOrder(user.id, orderId) });
});

async function photosFor(productIds: number[]) {
  if (!productIds.length) return new Map<number, Row>();
  const rows = await query(
    `SELECT id, photo, photo_zoom, photo_x, photo_y FROM products WHERE id IN (${productIds.map(() => "?").join(",")})`,
    productIds,
  );
  return new Map(rows.map((r) => [r.id as number, r]));
}

function toOrder(o: Row, items: Row[], photos: Map<number, Row>, reviewed: Map<string, number>) {
  return {
    id: o.id as number,
    invoiceNo: o.invoice_no as string,
    status: o.status as "diproses" | "dikirim" | "selesai" | "dibatalkan",
    createdAt: iso(o.created_at),
    paidAt: iso(o.paid_at),
    shippedAt: iso(o.shipped_at),
    deliveredAt: iso(o.delivered_at),
    receivedBy: o.received_by as string | null,
    cancelledAt: iso(o.cancelled_at),
    cancelledBy: o.cancelled_by as "pelanggan" | "gudang" | null,
    cancelReason: o.cancel_reason as string | null,
    resi: o.resi as string | null,
    recipientName: o.recipient_name as string,
    phone: o.phone as string,
    address: o.address as string,
    cityZone: o.city_zone as string,
    shipping: { code: o.shipping_code as string, name: o.shipping_name as string, eta: o.shipping_eta as string, cost: o.shipping_cost as number },
    payment: { method: o.payment_method as "va" | "qris" | "tempo", detail: o.payment_detail as string },
    subtotal: o.subtotal as number,
    discount: o.discount as number,
    total: o.total as number,
    itemCount: o.item_count as number,
    productCount: items.length,
    items: items.map((i) => {
      const ph = photos.get(i.product_id);
      return {
        productId: i.product_id as number,
        code: i.product_code as string,
        name: i.product_name as string,
        shortName: i.short_name as string,
        unit: i.unit as string,
        price: i.price as number,
        qty: i.qty as number,
        photo: ph ? { src: ph.photo, zoom: Number(ph.photo_zoom), x: Number(ph.photo_x), y: Number(ph.photo_y) } : null,
        reviewId: reviewed.get(`${o.id}:${i.product_id}`) ?? null,
      };
    }),
  };
}

export type Order = ReturnType<typeof toOrder>;

async function loadOrders(userId: number, where = "", params: unknown[] = []) {
  const orders = await query(`SELECT * FROM orders WHERE user_id = ? ${where} ORDER BY created_at DESC, id DESC`, [userId, ...params]);
  if (!orders.length) return [];
  const ids = orders.map((o) => o.id);
  const marks = ids.map(() => "?").join(",");
  const items = await query(`SELECT * FROM order_items WHERE order_id IN (${marks}) ORDER BY id`, ids);
  const reviews = await query(`SELECT id, order_id, product_id FROM reviews WHERE order_id IN (${marks})`, ids);
  const reviewed = new Map(reviews.map((r) => [`${r.order_id}:${r.product_id}`, r.id as number]));
  const photos = await photosFor([...new Set(items.map((i) => i.product_id as number))]);
  return orders.map((o) => toOrder(o, items.filter((i) => i.order_id === o.id), photos, reviewed));
}

export async function loadOrder(userId: number, id: number) {
  const [o] = await loadOrders(userId, "AND id = ?", [id]);
  if (!o) throw notFound("Pesanan tidak ditemukan.");
  return o;
}

ordersRouter.get("/orders", async (req, res) => {
  const status = typeof req.query.status === "string" ? req.query.status : "";
  const counts = await query<{ status: string; n: number }>(
    "SELECT status, COUNT(*) AS n FROM orders WHERE user_id = ? GROUP BY status",
    [req.user!.id],
  );
  const c = Object.fromEntries(counts.map((r) => [r.status, Number(r.n)]));
  const valid = ["diproses", "dikirim", "selesai", "dibatalkan"];
  const orders = valid.includes(status)
    ? await loadOrders(req.user!.id, "AND status = ?", [status])
    : await loadOrders(req.user!.id);
  res.json({
    counts: {
      semua: counts.reduce((s, r) => s + Number(r.n), 0),
      diproses: c.diproses ?? 0,
      dikirim: c.dikirim ?? 0,
      selesai: c.selesai ?? 0,
    },
    orders,
  });
});

ordersRouter.get("/orders/:id", async (req, res) => {
  res.json({ order: await loadOrder(req.user!.id, Number(req.params.id)) });
});

/** Pesan ulang: masukkan semua barang pesanan ke keranjang (dibatasi stok). */
ordersRouter.post("/orders/:id/reorder", async (req, res) => {
  const order = await loadOrder(req.user!.id, Number(req.params.id));
  const added: string[] = [];
  const skipped: string[] = [];
  for (const item of order.items) {
    const p = await queryOne<{ stock: number; is_active: number }>("SELECT stock, is_active FROM products WHERE id = ?", [item.productId]);
    if (!p || !p.is_active || p.stock <= 0) {
      skipped.push(item.shortName);
      continue;
    }
    await query(
      `INSERT INTO cart_items (user_id, product_id, qty) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE qty = LEAST(qty + VALUES(qty), ?)`,
      [req.user!.id, item.productId, Math.min(item.qty, p.stock), p.stock],
    );
    added.push(item.shortName);
  }
  res.json({ added, skipped });
});

const rupiah = (n: number) => "Rp " + n.toLocaleString("id-ID");
const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);

/** Faktur sederhana yang bisa dicetak atau disimpan sebagai PDF dari browser. */
ordersRouter.get("/orders/:id/faktur", async (req, res) => {
  const o = await loadOrder(req.user!.id, Number(req.params.id));
  const date = new Date(o.createdAt!).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
  const pay = { va: `Virtual account ${o.payment.detail}`, qris: "QRIS", tempo: "Tempo 14 hari" }[o.payment.method];
  const rows = o.items
    .map((i) => `<tr><td class="mono">${esc(i.code)}</td><td>${esc(i.name)}</td><td class="r">${i.qty} ${esc(i.unit)}</td><td class="r">${rupiah(i.price)}</td><td class="r">${rupiah(i.price * i.qty)}</td></tr>`)
    .join("");
  res.type("html").send(`<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>Faktur ${esc(o.invoiceNo)}</title>
<style>
body{font-family:"IBM Plex Sans",system-ui,sans-serif;color:#141a17;margin:40px auto;max-width:760px;padding:0 24px;font-size:14px}
h1{font-size:22px;margin:0 0 4px}.muted{color:#68726d}.mono{font-family:"IBM Plex Mono",monospace;font-size:12.5px}
table{width:100%;border-collapse:collapse;margin:24px 0}th,td{padding:10px 8px;border-bottom:1px solid #e2e7e4;text-align:left}
th{font-size:12.5px;color:#68726d;font-weight:500}.r{text-align:right}.tot td{border:0;padding:4px 8px}.grand td{font-weight:600;font-size:16px;padding-top:10px}
.head{display:flex;justify-content:space-between;gap:24px}.logo{font-weight:600;font-size:20px}.logo span{color:#1b5e45}
@media print{button{display:none}body{margin:0}}
button{margin-top:24px;background:#1b5e45;color:#fff;border:0;border-radius:6px;padding:10px 16px;font:inherit;cursor:pointer}
</style></head><body>
<div class="head"><div><div class="logo">DentaStok<span>.</span></div><div class="muted">Gudang Medan, WhatsApp 0812 3456 7890</div></div>
<div style="text-align:right"><h1>Faktur</h1><div class="mono">${esc(o.invoiceNo)}</div><div class="muted">${date}</div></div></div>
<p><strong>Kepada:</strong> ${esc(o.recipientName)}<br>${esc(o.address)}<br>${esc(o.cityZone)}<br>${esc(o.phone)}</p>
<table><thead><tr><th>Kode</th><th>Produk</th><th class="r">Jumlah</th><th class="r">Harga</th><th class="r">Subtotal</th></tr></thead><tbody>${rows}</tbody></table>
<table class="tot"><tr><td>Subtotal</td><td class="r">${rupiah(o.subtotal)}</td></tr>
<tr><td>Ongkos kirim, ${esc(o.shipping.name)}</td><td class="r">${rupiah(o.shipping.cost)}</td></tr>
${o.discount ? `<tr><td>Diskon langganan lab</td><td class="r">-${rupiah(o.discount)}</td></tr>` : ""}
<tr class="grand"><td>Total dibayar</td><td class="r">${rupiah(o.total)}</td></tr></table>
<p class="muted">Pembayaran: ${esc(pay)}. Status: ${esc(o.status)}.</p>
<button onclick="print()">Cetak atau simpan PDF</button>
</body></html>`);
});

/**
 * Batalkan pesanan yang masih diproses dan kembalikan stoknya. Dipakai pelanggan dan gudang.
 * Harus dipanggil di dalam transaksi.
 */
export async function cancelOrder(conn: PoolConnection, id: number, by: "pelanggan" | "gudang", reason: string, userId?: number) {
  const [rows] = await conn.query(
    `SELECT * FROM orders WHERE id = ? ${userId ? "AND user_id = ?" : ""} FOR UPDATE`,
    userId ? [id, userId] : [id],
  );
  const o = (rows as Row[])[0];
  if (!o) throw notFound("Pesanan tidak ditemukan.");
  if (o.status !== "diproses") {
    throw new HttpError(400, o.status === "dibatalkan" ? "Pesanan ini sudah dibatalkan." : "Pesanan yang sudah dikirim tidak bisa dibatalkan.");
  }
  const [items] = await conn.query("SELECT product_id, qty FROM order_items WHERE order_id = ?", [id]);
  for (const i of items as Row[]) {
    await conn.query("UPDATE products SET stock = stock + ?, popularity = GREATEST(popularity - ?, 0) WHERE id = ?", [i.qty, i.qty, i.product_id]);
  }
  await conn.query(
    "UPDATE orders SET status = 'dibatalkan', cancelled_at = NOW(), cancelled_by = ?, cancel_reason = ? WHERE id = ?",
    [by, reason, id],
  );
}

const cancelSchema = z.object({ reason: z.string().trim().min(3, "Pilih atau tulis alasan pembatalan.").max(200) });

/** Pelanggan membatalkan pesanan yang belum dikirim. Dana dianggap dikembalikan (simulasi). */
ordersRouter.post("/orders/:id/cancel", async (req, res) => {
  const { reason } = parse(cancelSchema, req.body);
  const id = Number(req.params.id);
  await transaction((conn) => cancelOrder(conn, id, "pelanggan", reason, req.user!.id));
  res.json({ order: await loadOrder(req.user!.id, id) });
});
