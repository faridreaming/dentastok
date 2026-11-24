import { Router } from "express";
import { z } from "zod";
import { requireUser } from "../auth.js";
import { query, queryOne } from "../db.js";
import { notFound, parse } from "../http.js";
import { iso, PRODUCT_COLUMNS, toProduct } from "../mappers.js";

export const catalogRouter = Router();

const PAGE_SIZE = 6;

async function categoriesWithCounts() {
  const rows = await query(
    `SELECT c.slug, c.name, c.description, c.photo, COUNT(p.id) AS product_count
     FROM categories c LEFT JOIN products p ON p.category_id = c.id
     GROUP BY c.id ORDER BY c.sort_order`,
  );
  return rows.map((r) => ({
    slug: r.slug as string,
    name: r.name as string,
    description: r.description as string,
    photo: r.photo as string,
    productCount: Number(r.product_count),
  }));
}

catalogRouter.get("/categories", async (_req, res) => {
  res.json({ categories: await categoriesWithCounts() });
});

catalogRouter.get("/shipping-methods", async (_req, res) => {
  const rows = await query("SELECT code, name, eta, cost FROM shipping_methods ORDER BY sort_order");
  res.json({ methods: rows });
});

/** Data beranda: papan stok, produk populer, kategori, dan saran pesan ulang. */
catalogRouter.get("/home", async (req, res) => {
  const popular = (
    await query(
      `SELECT ${PRODUCT_COLUMNS} FROM products p JOIN categories c ON c.id = p.category_id
       ORDER BY p.popularity DESC, p.id LIMIT 5`,
    )
  ).map(toProduct);

  let reorder: unknown[] = [];
  if (req.user) {
    // Untuk tiap produk yang pernah dipesan: tanggal terakhir, jumlah terakhir, dan rata-rata jarak antar pesanan
    const rows = await query(
      `SELECT ${PRODUCT_COLUMNS}, x.last_at, x.order_count, x.first_at,
              (SELECT oi2.qty FROM order_items oi2 JOIN orders o2 ON o2.id = oi2.order_id
               WHERE o2.user_id = ? AND oi2.product_id = p.id AND o2.status <> 'dibatalkan'
               ORDER BY o2.created_at DESC LIMIT 1) AS last_qty
       FROM (
         SELECT oi.product_id, MAX(o.created_at) AS last_at, MIN(o.created_at) AS first_at, COUNT(DISTINCT o.id) AS order_count
         FROM order_items oi JOIN orders o ON o.id = oi.order_id
         WHERE o.user_id = ? AND o.status <> 'dibatalkan' AND o.created_at >= NOW() - INTERVAL 365 DAY
         GROUP BY oi.product_id
       ) x
       JOIN products p ON p.id = x.product_id JOIN categories c ON c.id = p.category_id
       ORDER BY x.order_count DESC, x.last_at DESC
       LIMIT 3`,
      [req.user.id, req.user.id],
    );
    reorder = rows.map((r) => {
      const count = Number(r.order_count);
      const spanDays = (new Date(r.last_at).getTime() - new Date(r.first_at).getTime()) / 86400000;
      const intervalDays = count > 1 ? Math.round(spanDays / (count - 1)) : null;
      return { product: toProduct(r), lastOrderedAt: iso(r.last_at), lastQty: Number(r.last_qty), intervalDays };
    });
  }

  res.json({
    stockboard: popular,
    popular: popular.slice(0, 4),
    categories: await categoriesWithCounts(),
    reorder,
    updatedAt: new Date().toISOString(),
  });
});

const listSchema = z.object({
  category: z.string().optional(),
  q: z.string().trim().max(80).optional(),
  type: z.union([z.string(), z.array(z.string())]).optional(),
  brand: z.union([z.string(), z.array(z.string())]).optional(),
  avail: z.union([z.string(), z.array(z.string())]).optional(),
  sort: z.enum(["populer", "harga-naik", "harga-turun", "stok"]).optional().default("populer"),
  page: z.coerce.number().int().min(1).optional().default(1),
});

const asList = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

catalogRouter.get("/products", async (req, res) => {
  const q = parse(listSchema, req.query);
  const types = asList(q.type);
  const brands = asList(q.brand);
  const avail = asList(q.avail);

  // Kondisi dasar: kategori dan pencarian (dipakai juga untuk menghitung facet)
  const base: string[] = [];
  const baseParams: unknown[] = [];
  if (q.category) {
    base.push("c.slug = ?");
    baseParams.push(q.category);
  }
  if (q.q) {
    base.push("(p.name LIKE ? OR p.code LIKE ? OR p.brand LIKE ?)");
    const like = `%${q.q}%`;
    baseParams.push(like, like, like);
  }

  const filters = [...base];
  const params = [...baseParams];
  if (types.length) {
    filters.push(`p.type_label IN (${types.map(() => "?").join(",")})`);
    params.push(...types);
  }
  if (brands.length) {
    filters.push(`p.brand IN (${brands.map(() => "?").join(",")})`);
    params.push(...brands);
  }
  if (avail.length) {
    const parts: string[] = [];
    if (avail.includes("stok")) parts.push("p.stock > 0");
    if (avail.includes("preorder")) parts.push("p.preorder = 1");
    if (parts.length) filters.push(`(${parts.join(" OR ")})`);
  }

  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const baseWhere = base.length ? `WHERE ${base.join(" AND ")}` : "";
  const order = {
    populer: "p.popularity DESC, p.id",
    "harga-naik": "p.price ASC, p.id",
    "harga-turun": "p.price DESC, p.id",
    stok: "p.stock DESC, p.id",
  }[q.sort];

  const from = "FROM products p JOIN categories c ON c.id = p.category_id";
  const totalRow = await queryOne<{ n: number }>(`SELECT COUNT(*) AS n ${from} ${where}`, params);
  const total = Number(totalRow?.n ?? 0);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(q.page, pages);
  const rows = await query(`SELECT ${PRODUCT_COLUMNS} ${from} ${where} ORDER BY ${order} LIMIT ? OFFSET ?`, [
    ...params,
    PAGE_SIZE,
    (page - 1) * PAGE_SIZE,
  ]);

  // Facet dihitung dari kategori dan pencarian saja, supaya angka di filter tetap stabil
  const facetRows = await query(
    `SELECT p.type_label, p.brand, p.stock, p.preorder ${from} ${baseWhere}`,
    baseParams,
  );
  const count = (key: (r: any) => string | null) => {
    const m = new Map<string, number>();
    for (const r of facetRows) {
      const k = key(r);
      if (k) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return [...m.entries()].map(([value, n]) => ({ value, count: n })).sort((a, b) => a.value.localeCompare(b.value, "id"));
  };

  const category = q.category
    ? await queryOne("SELECT slug, name, description FROM categories WHERE slug = ?", [q.category])
    : null;
  if (q.category && !category) throw notFound("Kategori tidak ditemukan.");

  res.json({
    category,
    items: rows.map(toProduct),
    total,
    page,
    pages,
    pageSize: PAGE_SIZE,
    facets: {
      categories: await categoriesWithCounts(),
      types: count((r) => r.type_label),
      brands: count((r) => r.brand),
      availability: [
        { value: "stok", count: facetRows.filter((r) => r.stock > 0).length },
        { value: "preorder", count: facetRows.filter((r) => r.preorder).length },
      ],
    },
  });
});

catalogRouter.get("/products/:code", async (req, res) => {
  const row = await queryOne(
    `SELECT ${PRODUCT_COLUMNS}, p.headline, p.description, p.uses, p.specs
     FROM products p JOIN categories c ON c.id = p.category_id WHERE p.code = ?`,
    [req.params.code],
  );
  if (!row) throw notFound("Produk tidak ditemukan.");

  const reviews = await query(
    `SELECT r.id, r.rating, r.body, r.tags, r.created_at, u.org_name, u.city_zone
     FROM reviews r JOIN users u ON u.id = r.user_id
     WHERE r.product_id = ? AND r.status = 'tampil' ORDER BY r.created_at DESC`,
    [row.id],
  );
  const photos = reviews.length
    ? await query(
        `SELECT review_id, path FROM review_photos WHERE review_id IN (${reviews.map(() => "?").join(",")}) ORDER BY sort_order`,
        reviews.map((r) => r.id),
      )
    : [];
  const avg = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : null;

  const alert = req.user
    ? await queryOne("SELECT 1 FROM stock_alerts WHERE user_id = ? AND product_id = ?", [req.user.id, row.id])
    : null;

  res.json({
    product: {
      ...toProduct(row),
      headline: row.headline as string,
      description: row.description as string,
      uses: row.uses as string[],
      specs: row.specs as [string, string][],
    },
    rating: { average: avg === null ? null : Math.round(avg * 10) / 10, count: reviews.length },
    reviews: reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      body: r.body,
      tags: r.tags,
      createdAt: iso(r.created_at),
      author: r.org_name,
      city: String(r.city_zone).split(",")[0],
      photos: photos.filter((p) => p.review_id === r.id).map((p) => p.path),
    })),
    alertRequested: !!alert,
  });
});

/** "Kabari saat tersedia" */
catalogRouter.post("/products/:code/alert", requireUser, async (req, res) => {
  const p = await queryOne<{ id: number }>("SELECT id FROM products WHERE code = ?", [req.params.code]);
  if (!p) throw notFound("Produk tidak ditemukan.");
  await query("INSERT IGNORE INTO stock_alerts (user_id, product_id) VALUES (?, ?)", [req.user!.id, p.id]);
  res.json({ ok: true });
});
