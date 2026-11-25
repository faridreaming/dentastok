import { Router } from "express";
import { z } from "zod";
import { requireGudang } from "../auth.js";
import { query, queryOne } from "../db.js";
import { parse } from "../http.js";

/** Laporan penjualan untuk panel gudang. Pesanan dibatalkan tidak dihitung sebagai penjualan. */
export const reportRouter = Router();
reportRouter.use("/admin/report", requireGudang);

const schema = z.object({ days: z.coerce.number().int().refine((d) => [7, 30, 90, 365].includes(d), "Rentang tidak dikenal.").optional().default(30) });

reportRouter.get("/admin/report", async (req, res) => {
  const { days } = parse(schema, req.query);
  const monthly = days === 365;
  // Periode sekarang: hari ini dan (days - 1) hari sebelumnya, atau 12 bulan kalender untuk laporan tahunan.
  // Periode pembanding: panjang yang sama tepat sebelumnya. Semua tanggal memakai jam MySQL (sesi WIB).
  const start = monthly ? "DATE_FORMAT(CURDATE() - INTERVAL 11 MONTH, '%Y-%m-01')" : "CURDATE() - INTERVAL ? DAY";
  const prevStart = monthly ? "DATE_FORMAT(CURDATE() - INTERVAL 23 MONTH, '%Y-%m-01')" : "CURDATE() - INTERVAL ? DAY";
  const cur = `o.created_at >= ${start}`;
  const prev = `o.created_at >= ${prevStart} AND o.created_at < ${start}`;
  const sold = "o.status <> 'dibatalkan'";

  const totals = async (where: string, params: unknown[]) =>
    queryOne(
      `SELECT COUNT(*) AS orders, COALESCE(SUM(o.total), 0) AS revenue, COALESCE(SUM(o.item_count), 0) AS units,
              COALESCE(SUM(o.discount), 0) AS discount, COUNT(DISTINCT o.user_id) AS customers
       FROM orders o WHERE ${sold} AND ${where}`,
      params,
    );
  // Parameter untuk placeholder ? di atas (laporan tahunan tidak memakai parameter)
  const pCur = monthly ? [] : [days - 1];
  const pPrev = monthly ? [] : [2 * days - 1, days - 1];
  const now = await totals(cur, pCur);
  const before = await totals(prev, pPrev);

  const cancelled = await queryOne<{ n: number }>(`SELECT COUNT(*) AS n FROM orders o WHERE o.status = 'dibatalkan' AND ${cur}`, pCur);

  // Deret waktu: per hari untuk 7/30/90 hari, per bulan untuk 12 bulan
  const bucket = monthly ? "DATE_FORMAT(o.created_at, '%Y-%m-01')" : "DATE(o.created_at)";
  const seriesRows = await query(
    `SELECT ${bucket} AS d, COUNT(*) AS orders, SUM(o.total) AS revenue
     FROM orders o WHERE ${sold} AND ${cur} GROUP BY d ORDER BY d`,
    pCur,
  );
  const byDay = new Map(seriesRows.map((r) => [String(r.d instanceof Date ? ymd(r.d) : r.d).slice(0, 10), r]));
  const series: { date: string; orders: number; revenue: number }[] = [];
  const todayRow = await queryOne<{ d: string }>("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS d");
  const [ty, tm, td] = String(todayRow?.d).split("-").map(Number);
  const today = new Date(ty, tm - 1, td);
  if (monthly) {
    for (let i = 11; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
      const key = ymd(d);
      const r = byDay.get(key);
      series.push({ date: key, orders: Number(r?.orders ?? 0), revenue: Number(r?.revenue ?? 0) });
    }
  } else {
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const key = ymd(d);
      const r = byDay.get(key);
      series.push({ date: key, orders: Number(r?.orders ?? 0), revenue: Number(r?.revenue ?? 0) });
    }
  }

  const topProducts = await query(
    `SELECT oi.product_id, p.code, p.short_name, p.photo, p.photo_zoom, p.photo_x, p.photo_y, p.stock, p.unit,
            SUM(oi.qty) AS units, SUM(oi.qty * oi.price) AS revenue
     FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN products p ON p.id = oi.product_id
     WHERE ${sold} AND ${cur} GROUP BY oi.product_id ORDER BY revenue DESC LIMIT 5`,
    pCur,
  );

  const byCategory = await query(
    `SELECT c.slug, c.name, SUM(oi.qty * oi.price) AS revenue, SUM(oi.qty) AS units
     FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN products p ON p.id = oi.product_id JOIN categories c ON c.id = p.category_id
     WHERE ${sold} AND ${cur} GROUP BY c.id ORDER BY revenue DESC`,
    pCur,
  );

  const byPayment = await query(
    `SELECT o.payment_method AS method, COUNT(*) AS orders, SUM(o.total) AS revenue
     FROM orders o WHERE ${sold} AND ${cur} GROUP BY o.payment_method ORDER BY revenue DESC`,
    pCur,
  );

  const topCustomers = await query(
    `SELECT u.org_name, u.city_zone, COUNT(*) AS orders, SUM(o.total) AS revenue
     FROM orders o JOIN users u ON u.id = o.user_id
     WHERE ${sold} AND ${cur} GROUP BY u.id ORDER BY revenue DESC LIMIT 5`,
    pCur,
  );

  const lowStock = await query(
    `SELECT p.id, p.code, p.short_name, p.stock, p.unit, p.restock_date,
            (SELECT COUNT(*) FROM stock_alerts a WHERE a.product_id = p.id) AS alerts
     FROM products p WHERE p.is_active = 1 AND p.stock <= 6 ORDER BY p.stock, p.popularity DESC LIMIT 8`,
  );

  const num = (r: any) => ({
    orders: Number(r?.orders ?? 0),
    revenue: Number(r?.revenue ?? 0),
    units: Number(r?.units ?? 0),
    discount: Number(r?.discount ?? 0),
    customers: Number(r?.customers ?? 0),
  });
  const n = num(now);
  const b = num(before);

  res.json({
    days,
    granularity: monthly ? "bulan" : "hari",
    totals: { ...n, averageOrder: n.orders ? Math.round(n.revenue / n.orders) : 0, cancelled: Number(cancelled?.n ?? 0) },
    previous: { ...b, averageOrder: b.orders ? Math.round(b.revenue / b.orders) : 0 },
    series,
    topProducts: topProducts.map((r) => ({
      productId: r.product_id,
      code: r.code,
      name: r.short_name,
      photo: { src: r.photo, zoom: Number(r.photo_zoom), x: Number(r.photo_x), y: Number(r.photo_y) },
      units: Number(r.units),
      revenue: Number(r.revenue),
      stock: r.stock,
      unit: r.unit,
    })),
    byCategory: byCategory.map((r) => ({ slug: r.slug, name: r.name, revenue: Number(r.revenue), units: Number(r.units) })),
    byPayment: byPayment.map((r) => ({ method: r.method, orders: Number(r.orders), revenue: Number(r.revenue) })),
    topCustomers: topCustomers.map((r) => ({ name: r.org_name, city: String(r.city_zone).split(",")[0], orders: Number(r.orders), revenue: Number(r.revenue) })),
    lowStock: lowStock.map((r) => ({
      id: r.id, code: r.code, name: r.short_name, stock: r.stock, unit: r.unit,
      restockDate: r.restock_date ? ymd(new Date(r.restock_date)) : null, alerts: Number(r.alerts),
    })),
  });
});

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
