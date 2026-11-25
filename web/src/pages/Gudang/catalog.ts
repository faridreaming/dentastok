import { useQueryClient } from "@tanstack/react-query";
import { ApiError, type Category, type ProductDetail } from "../../lib/api";

/* ---------- Tipe data CRUD katalog (server/src/routes/adminCatalog.ts) ---------- */

export type AdminProductDetail = ProductDetail & {
  categoryId: number;
  orderLines: number;
  unitsSold: number;
  alertCount: number;
  createdAt: string;
  updatedAt: string;
};

export type AdminCategory = Category & { archivedCount: number };

export interface DeleteResult {
  deleted?: boolean;
  archived?: boolean;
  message: string;
}

/** Kirim FormData dengan POST atau PUT, galat sama seperti lib/api.ts (ApiError berpesan Indonesia). */
export async function sendForm<T>(method: "POST" | "PUT", url: string, body: FormData): Promise<T> {
  let res: Response;
  try {
    res = await fetch("/api" + url, { method, body, credentials: "same-origin" });
  } catch {
    throw new ApiError(0, "Tidak bisa terhubung ke server. Pastikan server berjalan.");
  }
  const data = res.headers.get("content-type")?.includes("application/json") ? await res.json() : null;
  if (!res.ok) throw new ApiError(res.status, data?.error || `Permintaan gagal (${res.status}).`);
  return data as T;
}

/** Slug seperti di server: huruf kecil, angka, tanda hubung, maksimal 40 karakter. */
export function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/&/g, " dan ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/** Fokuskan field pertama yang galat (dipakai setelah validasi klien). */
export function focusFirstError(form: HTMLFormElement | null) {
  const el = form?.querySelector<HTMLElement>("[aria-invalid='true']");
  el?.focus();
  el?.scrollIntoView({ block: "center", behavior: "smooth" });
}

/**
 * Setelah katalog berubah: muat ulang semua data selain akun (admin, beranda, katalog, produk, kategori, keranjang).
 * Detail produk admin (["admin", "product", id]) dilewati: selalu dimuat saat form dibuka,
 * dan setelah produk dihapus memuatnya lagi hanya menghasilkan 404.
 */
export function useRefreshCatalog() {
  const qc = useQueryClient();
  return () =>
    qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "me" && !(q.queryKey[0] === "admin" && q.queryKey[1] === "product") });
}
