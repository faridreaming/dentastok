import type { Row } from "./db.js";

/** Kolom produk yang dipakai di semua daftar. Alias `p` untuk products, `c` untuk categories. */
export const PRODUCT_COLUMNS = `
  p.id, p.code, p.name, p.short_name, p.brand, p.type_label, p.price, p.subscriber_price, p.unit,
  p.stock, p.restock_date, p.preorder, p.photo, p.photo_zoom, p.photo_x, p.photo_y, p.popularity, p.is_active,
  c.slug AS category_slug, c.name AS category_name`;

export function toProduct(r: Row) {
  return {
    id: r.id as number,
    code: r.code as string,
    name: r.name as string,
    shortName: r.short_name as string,
    brand: r.brand as string,
    category: { slug: r.category_slug as string, name: r.category_name as string },
    typeLabel: (r.type_label as string) ?? null,
    price: r.price as number,
    subscriberPrice: (r.subscriber_price as number) ?? null,
    unit: r.unit as string,
    stock: r.stock as number,
    restockDate: r.restock_date ? toDateOnly(r.restock_date) : null,
    preorder: !!r.preorder,
    photo: { src: r.photo as string, zoom: Number(r.photo_zoom), x: Number(r.photo_x), y: Number(r.photo_y) },
    popularity: r.popularity as number,
    isActive: r.is_active === undefined ? true : !!r.is_active,
  };
}

export type Product = ReturnType<typeof toProduct>;

/** Tanggal DATE dari MySQL menjadi "YYYY-MM-DD" tanpa geser zona waktu. */
export function toDateOnly(d: Date | string): string {
  if (typeof d === "string") return d.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const iso = (d: Date | null | undefined) => (d ? new Date(d).toISOString() : null);

/** Harga yang dibayar pengguna untuk satu produk (harga langganan bila berlaku). */
export function effectivePrice(p: { price: number; subscriberPrice: number | null }, isSubscriber: boolean) {
  return isSubscriber && p.subscriberPrice != null ? p.subscriberPrice : p.price;
}

export function toCategory(r: Row) {
  return {
    id: r.id as number,
    slug: r.slug as string,
    name: r.name as string,
    description: r.description as string,
    photo: { src: r.photo as string, zoom: Number(r.photo_zoom), x: Number(r.photo_x), y: Number(r.photo_y) },
    sortOrder: r.sort_order as number,
    productCount: Number(r.product_count ?? 0),
  };
}
