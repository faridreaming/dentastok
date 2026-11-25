import { useQueryClient } from "@tanstack/react-query";
import type { OrderStatus, Product } from "../../lib/api";

/* ---------- Tipe data panel gudang (server/src/routes/admin.ts) ---------- */

export interface AdminOrder {
  id: number;
  invoiceNo: string;
  orgName: string;
  recipientName: string;
  cityZone: string;
  status: OrderStatus;
  total: number;
  itemCount: number;
  shippingName: string;
  resi: string | null;
  createdAt: string;
  shippedAt: string | null;
  deliveredAt: string | null;
  cancelledAt: string | null;
  cancelledBy: "pelanggan" | "gudang" | null;
  cancelReason: string | null;
}
export interface AdminOrders {
  counts: Partial<Record<OrderStatus, number>>;
  orders: AdminOrder[];
}
export type AdminProduct = Product & { alertCount: number };
export interface AdminReview {
  id: number;
  rating: number;
  body: string;
  status: "menunggu" | "tampil";
  createdAt: string;
  author: string;
  productName: string;
  productCode: string;
  photos: string[];
}


export const STATUS_LABEL: Record<OrderStatus, string> = {
  diproses: "Diproses",
  dikirim: "Dikirim",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};
export const STATUSES: OrderStatus[] = ["diproses", "dikirim", "selesai", "dibatalkan"];

/** Setelah data gudang berubah, semua data selain akun dimuat ulang (stok, beranda, produk, keranjang, riwayat). */
export function useRefreshAll() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "me" });
}

export function FilterChip({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count?: number }) {
  return (
    <button type="button" className={"gd-chip" + (active ? " is-active" : "")} aria-pressed={active} onClick={onClick}>
      {label}
      {count !== undefined && <span className="gd-chip__count">{count}</span>}
    </button>
  );
}
