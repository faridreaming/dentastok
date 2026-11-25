import { Router } from "express";
import { z } from "zod";
import { requireGudang } from "../auth.js";
import { query, queryOne } from "../db.js";
import { HttpError, notFound, parse } from "../http.js";
import { PRODUCT_COLUMNS, toCategory, toProduct } from "../mappers.js";
import { photoUpload, publicPath, removeFiles, removeUpload } from "../upload.js";

/**
 * CRUD produk dan kategori untuk tim gudang, termasuk unggah foto.
 * Form dikirim sebagai multipart/form-data: semua field berupa teks, foto di field "photo".
 * Tanpa file baru, foto lama dipakai, atau foto bawaan dipilih lewat field "photoSrc" (/img/...).
 */
export const adminCatalogRouter = Router();
adminCatalogRouter.use("/admin", requireGudang);

/** Foto bawaan yang ada di web/public/img, bisa dipilih tanpa mengunggah. */
export const BUILTIN_PHOTOS = [
  "/img/gips.jpg",
  "/img/model-gips.jpg",
  "/img/wax.jpg",
  "/img/bur.jpg",
  "/img/pmma.jpg",
  "/img/alginat.jpg",
  "/img/sarung-tangan.jpg",
  "/img/poles.jpg",
];

adminCatalogRouter.get("/admin/photos", (_req, res) => {
  res.json({ photos: BUILTIN_PHOTOS });
});

/* ---------- Field bersama ---------- */

const emptyToUndef = (v: unknown) => (v === "" || v === "null" || v === undefined ? undefined : v);
const intField = (msg: string, min = 0) => z.preprocess(emptyToUndef, z.coerce.number({ message: msg }).int(msg).min(min, msg));
const optInt = (msg: string) => z.preprocess(emptyToUndef, z.coerce.number({ message: msg }).int(msg).min(0, msg).optional());
const fraction = z.preprocess(emptyToUndef, z.coerce.number().min(0).max(1).optional());
const zoom = z.preprocess(emptyToUndef, z.coerce.number().min(1, "Zoom minimal 1x.").max(3, "Zoom maksimal 3x.").optional());
const bool = z.preprocess((v) => v === true || v === "true" || v === "1" || v === "on", z.boolean());
const jsonArray = <T extends z.ZodTypeAny>(item: T) =>
  z.preprocess((v) => {
    if (typeof v !== "string") return v ?? [];
    try {
      return JSON.parse(v);
    } catch {
      return null;
    }
  }, z.array(item, { message: "Format daftar tidak valid." }));

const photoSrc = z.preprocess(emptyToUndef, z.string().refine((v) => BUILTIN_PHOTOS.includes(v) || v.startsWith("/uploads/"), "Foto tidak dikenal.").optional());

/* ---------- Produk ---------- */

const productSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9-]{2,19}$/, "Kode produk 3 sampai 20 karakter: huruf besar, angka, dan tanda hubung."),
  name: z.string().trim().min(3, "Nama produk minimal 3 huruf.").max(160),
  shortName: z.string().trim().min(3, "Nama ringkas minimal 3 huruf.").max(120),
  brand: z.string().trim().min(2, "Isi merek.").max(60),
  categoryId: intField("Pilih kategori.", 1),
  typeLabel: z.preprocess(emptyToUndef, z.string().trim().max(60).optional()),
  price: intField("Harga harus angka rupiah.", 1),
  subscriberPrice: optInt("Harga langganan harus angka rupiah."),
  unit: z.string().trim().min(1, "Isi satuan, mis. ember atau kotak.").max(20),
  stock: intField("Stok harus angka 0 atau lebih."),
  restockDate: z.preprocess(emptyToUndef, z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal masuk tidak valid.").optional()),
  preorder: bool.optional().default(false),
  isActive: bool.optional().default(true),
  headline: z.string().trim().max(160).optional().default(""),
  description: z.string().trim().min(10, "Deskripsi minimal 10 karakter.").max(3000),
  uses: jsonArray(z.string().trim().min(1).max(80)).pipe(z.array(z.string()).max(12, "Maksimal 12 kegunaan.")),
  specs: jsonArray(z.tuple([z.string().trim().min(1).max(60), z.string().trim().min(1).max(120)])).pipe(
    z.array(z.tuple([z.string(), z.string()])).max(20, "Maksimal 20 baris spesifikasi."),
  ),
  photoSrc,
  photoZoom: zoom,
  photoX: fraction,
  photoY: fraction,
});

const productUpload = photoUpload("products");

async function loadAdminProduct(id: number) {
  const row = await queryOne(
    `SELECT ${PRODUCT_COLUMNS}, p.category_id, p.headline, p.description, p.uses, p.specs, p.created_at, p.updated_at,
       (SELECT COUNT(*) FROM order_items oi WHERE oi.product_id = p.id) AS order_lines,
       (SELECT COALESCE(SUM(oi.qty), 0) FROM order_items oi JOIN orders o ON o.id = oi.order_id
          WHERE oi.product_id = p.id AND o.status <> 'dibatalkan') AS units_sold,
       (SELECT COUNT(*) FROM stock_alerts a WHERE a.product_id = p.id) AS alert_count
     FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ?`,
    [id],
  );
  if (!row) throw notFound("Produk tidak ditemukan.");
  return {
    ...toProduct(row),
    categoryId: row.category_id as number,
    headline: row.headline as string,
    description: row.description as string,
    uses: row.uses as string[],
    specs: row.specs as [string, string][],
    orderLines: Number(row.order_lines),
    unitsSold: Number(row.units_sold),
    alertCount: Number(row.alert_count),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

adminCatalogRouter.get("/admin/products/:id", async (req, res) => {
  res.json({ product: await loadAdminProduct(Number(req.params.id)) });
});

async function assertCategory(id: number) {
  const c = await queryOne("SELECT id FROM categories WHERE id = ?", [id]);
  if (!c) throw new HttpError(400, "Kategori tidak ditemukan.");
}

async function assertUniqueCode(code: string, exceptId = 0) {
  const d = await queryOne("SELECT id FROM products WHERE code = ? AND id <> ?", [code, exceptId]);
  if (d) throw new HttpError(409, `Kode ${code} sudah dipakai produk lain.`);
}

function validatePrices(b: z.infer<typeof productSchema>) {
  if (b.subscriberPrice !== undefined && b.subscriberPrice >= b.price) {
    throw new HttpError(400, "Harga langganan harus lebih murah dari harga biasa.");
  }
}

/** Tambah produk baru. Foto wajib: unggah file atau pilih foto bawaan. */
adminCatalogRouter.post("/admin/products", productUpload.single("photo"), async (req, res) => {
  try {
    const b = parse(productSchema, req.body);
    validatePrices(b);
    await assertCategory(b.categoryId);
    await assertUniqueCode(b.code);
    const photo = req.file ? publicPath("products", req.file) : b.photoSrc;
    if (!photo) throw new HttpError(400, "Unggah foto produk atau pilih foto yang tersedia.");
    const result: any = await query(
      `INSERT INTO products (code, name, short_name, brand, category_id, type_label, price, subscriber_price, unit, stock,
         restock_date, preorder, is_active, headline, description, uses, specs, photo, photo_zoom, photo_x, photo_y, popularity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        b.code, b.name, b.shortName, b.brand, b.categoryId, b.typeLabel ?? null, b.price, b.subscriberPrice ?? null, b.unit, b.stock,
        b.stock > 0 ? null : b.restockDate ?? null, b.preorder ? 1 : 0, b.isActive ? 1 : 0, b.headline, b.description,
        JSON.stringify(b.uses), JSON.stringify(b.specs), photo, b.photoZoom ?? 1, b.photoX ?? 0.5, b.photoY ?? 0.5,
      ],
    );
    res.status(201).json({ product: await loadAdminProduct(result.insertId) });
  } catch (err) {
    removeFiles(req.file);
    throw err;
  }
});

/** Ubah semua data produk. Foto lama tetap dipakai bila tidak ada foto baru. */
adminCatalogRouter.put("/admin/products/:id", productUpload.single("photo"), async (req, res) => {
  const id = Number(req.params.id);
  try {
    const old = await queryOne<{ photo: string }>("SELECT photo FROM products WHERE id = ?", [id]);
    if (!old) throw notFound("Produk tidak ditemukan.");
    const b = parse(productSchema, req.body);
    validatePrices(b);
    await assertCategory(b.categoryId);
    await assertUniqueCode(b.code, id);
    const photo = req.file ? publicPath("products", req.file) : b.photoSrc ?? old.photo;
    await query(
      `UPDATE products SET code = ?, name = ?, short_name = ?, brand = ?, category_id = ?, type_label = ?, price = ?,
         subscriber_price = ?, unit = ?, stock = ?, restock_date = ?, preorder = ?, is_active = ?, headline = ?, description = ?,
         uses = ?, specs = ?, photo = ?, photo_zoom = ?, photo_x = ?, photo_y = ?
       WHERE id = ?`,
      [
        b.code, b.name, b.shortName, b.brand, b.categoryId, b.typeLabel ?? null, b.price, b.subscriberPrice ?? null, b.unit, b.stock,
        b.stock > 0 ? null : b.restockDate ?? null, b.preorder ? 1 : 0, b.isActive ? 1 : 0, b.headline, b.description,
        JSON.stringify(b.uses), JSON.stringify(b.specs), photo, b.photoZoom ?? 1, b.photoX ?? 0.5, b.photoY ?? 0.5, id,
      ],
    );
    if (photo !== old.photo) removeUpload(old.photo);
    res.json({ product: await loadAdminProduct(id) });
  } catch (err) {
    removeFiles(req.file);
    throw err;
  }
});

/**
 * Hapus produk. Produk yang pernah dipesan atau diulas tidak bisa dihapus permanen
 * (riwayat dan faktur masih merujuknya), jadi diarsipkan: tidak tampil di toko, tetap ada di riwayat.
 */
adminCatalogRouter.delete("/admin/products/:id", async (req, res) => {
  const id = Number(req.params.id);
  const p = await queryOne<{ photo: string; short_name: string }>("SELECT photo, short_name FROM products WHERE id = ?", [id]);
  if (!p) throw notFound("Produk tidak ditemukan.");
  const used = await queryOne<{ n: number }>(
    "SELECT (SELECT COUNT(*) FROM order_items WHERE product_id = ?) + (SELECT COUNT(*) FROM reviews WHERE product_id = ?) AS n",
    [id, id],
  );
  if (Number(used?.n ?? 0) > 0) {
    await query("UPDATE products SET is_active = 0 WHERE id = ?", [id]);
    await query("DELETE FROM cart_items WHERE product_id = ?", [id]);
    res.json({ archived: true, message: `${p.short_name} sudah pernah dipesan, jadi diarsipkan (tidak tampil di toko).` });
    return;
  }
  await query("DELETE FROM products WHERE id = ?", [id]);
  removeUpload(p.photo);
  res.json({ deleted: true, message: `${p.short_name} dihapus.` });
});

/* ---------- Kategori ---------- */

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, " dan ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

const categorySchema = z.object({
  name: z.string().trim().min(2, "Nama kategori minimal 2 huruf.").max(80),
  slug: z.preprocess(emptyToUndef, z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,40}$/, "Slug hanya huruf kecil, angka, dan tanda hubung.").optional()),
  description: z.string().trim().max(255).optional().default(""),
  sortOrder: z.preprocess(emptyToUndef, z.coerce.number().int().min(0).max(999).optional()),
  photoSrc,
  photoZoom: zoom,
  photoX: fraction,
  photoY: fraction,
});

const categoryUpload = photoUpload("categories");

async function loadAdminCategory(id: number) {
  const row = await queryOne(
    `SELECT c.*, COUNT(p.id) AS product_count, SUM(p.is_active = 0) AS archived_count
     FROM categories c LEFT JOIN products p ON p.category_id = c.id WHERE c.id = ? GROUP BY c.id`,
    [id],
  );
  if (!row) throw notFound("Kategori tidak ditemukan.");
  return { ...toCategory(row), archivedCount: Number(row.archived_count ?? 0) };
}

adminCatalogRouter.get("/admin/categories", async (_req, res) => {
  const rows = await query(
    `SELECT c.*, COUNT(p.id) AS product_count, SUM(p.is_active = 0) AS archived_count
     FROM categories c LEFT JOIN products p ON p.category_id = c.id GROUP BY c.id ORDER BY c.sort_order, c.name`,
  );
  res.json({ categories: rows.map((r) => ({ ...toCategory(r), archivedCount: Number(r.archived_count ?? 0) })) });
});

async function assertUniqueSlug(slug: string, exceptId = 0) {
  const d = await queryOne("SELECT id FROM categories WHERE slug = ? AND id <> ?", [slug, exceptId]);
  if (d) throw new HttpError(409, `Slug "${slug}" sudah dipakai kategori lain.`);
}

adminCatalogRouter.post("/admin/categories", categoryUpload.single("photo"), async (req, res) => {
  try {
    const b = parse(categorySchema, req.body);
    const slug = b.slug ?? slugify(b.name);
    if (slug.length < 2) throw new HttpError(400, "Slug tidak valid.");
    await assertUniqueSlug(slug);
    const photo = req.file ? publicPath("categories", req.file) : b.photoSrc;
    if (!photo) throw new HttpError(400, "Unggah foto kategori atau pilih foto yang tersedia.");
    const max = await queryOne<{ m: number }>("SELECT COALESCE(MAX(sort_order), 0) AS m FROM categories");
    const result: any = await query(
      "INSERT INTO categories (slug, name, description, photo, photo_zoom, photo_x, photo_y, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [slug, b.name, b.description, photo, b.photoZoom ?? 1, b.photoX ?? 0.5, b.photoY ?? 0.5, b.sortOrder ?? Number(max?.m ?? 0) + 1],
    );
    res.status(201).json({ category: await loadAdminCategory(result.insertId) });
  } catch (err) {
    removeFiles(req.file);
    throw err;
  }
});

adminCatalogRouter.put("/admin/categories/:id", categoryUpload.single("photo"), async (req, res) => {
  const id = Number(req.params.id);
  try {
    const old = await queryOne<{ photo: string; slug: string; sort_order: number }>("SELECT photo, slug, sort_order FROM categories WHERE id = ?", [id]);
    if (!old) throw notFound("Kategori tidak ditemukan.");
    const b = parse(categorySchema, req.body);
    const slug = b.slug ?? old.slug;
    await assertUniqueSlug(slug, id);
    const photo = req.file ? publicPath("categories", req.file) : b.photoSrc ?? old.photo;
    await query(
      "UPDATE categories SET slug = ?, name = ?, description = ?, photo = ?, photo_zoom = ?, photo_x = ?, photo_y = ?, sort_order = ? WHERE id = ?",
      [slug, b.name, b.description, photo, b.photoZoom ?? 1, b.photoX ?? 0.5, b.photoY ?? 0.5, b.sortOrder ?? old.sort_order, id],
    );
    if (photo !== old.photo) removeUpload(old.photo);
    res.json({ category: await loadAdminCategory(id) });
  } catch (err) {
    removeFiles(req.file);
    throw err;
  }
});

/** Hapus kategori. Hanya bila tidak ada produk di dalamnya (termasuk yang diarsipkan). */
adminCatalogRouter.delete("/admin/categories/:id", async (req, res) => {
  const c = await loadAdminCategory(Number(req.params.id));
  if (c.productCount > 0) {
    throw new HttpError(409, `Kategori ${c.name} masih berisi ${c.productCount} produk. Pindahkan atau hapus produknya dulu.`);
  }
  await query("DELETE FROM categories WHERE id = ?", [c.id]);
  removeUpload(c.photo.src);
  res.json({ deleted: true, message: `Kategori ${c.name} dihapus.` });
});
