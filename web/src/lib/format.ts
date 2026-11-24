/** Format angka, tanggal, dan status stok dalam Bahasa Indonesia. */

export const rupiah = (n: number) => "Rp " + Math.round(n).toLocaleString("id-ID");

const TZ = "Asia/Jakarta";

/** "14 Sep 2026" */
export const dateShort = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: TZ }).replace(".", "") : "";

/** "14 Sep" */
export const dayMonth = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: TZ }).replace(".", "") : "";

/** "22 Agustus 2026" */
export const dateLong = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: TZ }) : "";

/** "09.40" */
export const timeHM = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).replace(":", ".") : "";

/** Tanggal tanpa jam (YYYY-MM-DD) menjadi "30 Sep" tanpa geser zona waktu. */
export const dateOnlyShort = (ymd: string | null) => {
  if (!ymd) return "";
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("id-ID", { day: "numeric", month: "short", timeZone: "UTC" }).replace(".", "");
};

export type StockLevel = "ok" | "low" | "out";

/** Meter stok lima ruas: banyak (hijau), menipis 6 ke bawah (oranye), habis (kosong). */
export function stockInfo(p: { stock: number; restockDate: string | null }) {
  const s = p.stock;
  if (s <= 0) {
    return { level: "out" as StockLevel, bars: 0, label: p.restockDate ? `Habis, masuk ${dateOnlyShort(p.restockDate)}` : "Habis" };
  }
  if (s <= 6) return { level: "low" as StockLevel, bars: s >= 5 ? 2 : 1, label: `Sisa ${s}` };
  return { level: "ok" as StockLevel, bars: Math.min(5, Math.ceil(s / 5)), label: `${s} tersedia` };
}

/** "tiap 30 hari", "tiap 3 minggu", "tiap 2 bulan" */
export function intervalLabel(days: number | null) {
  if (!days) return "Baru sekali dipesan";
  if (days < 21) return `Biasanya dipesan tiap ${days} hari`;
  if (days < 28) return `Biasanya dipesan tiap ${Math.round(days / 7)} minggu`;
  if (days <= 40) return `Biasanya dipesan tiap ${days} hari`;
  return `Biasanya dipesan tiap ${Math.round(days / 30)} bulan`;
}

export const paymentLabel = (m: { method: "va" | "qris" | "tempo"; detail: string }) =>
  m.method === "va" ? `Virtual account ${m.detail}`.trim() : m.method === "qris" ? "QRIS" : "Tempo 14 hari";
