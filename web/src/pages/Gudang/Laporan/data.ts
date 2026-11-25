import type { Photo } from "../../../lib/api";

/* ---------- Bentuk respons GET /api/admin/report (server/src/routes/report.ts) ---------- */

export type RangeDays = 7 | 30 | 90 | 365;

export interface ReportTotals {
  orders: number;
  revenue: number;
  units: number;
  discount: number;
  customers: number;
  averageOrder: number;
}
export interface ReportPoint {
  date: string; // YYYY-MM-DD (hari) atau YYYY-MM-01 (bulan)
  orders: number;
  revenue: number;
}
export type PaymentMethod = "va" | "qris" | "tempo";
export interface Report {
  days: RangeDays;
  granularity: "hari" | "bulan";
  totals: ReportTotals & { cancelled: number };
  previous: ReportTotals;
  series: ReportPoint[];
  topProducts: { productId: number; code: string; name: string; photo: Photo; units: number; revenue: number; stock: number; unit: string }[];
  byCategory: { slug: string; name: string; revenue: number; units: number }[];
  byPayment: { method: PaymentMethod; orders: number; revenue: number }[];
  topCustomers: { name: string; city: string; orders: number; revenue: number }[];
  lowStock: { id: number; code: string; name: string; stock: number; unit: string; restockDate: string | null; alerts: number }[];
}

export const RANGES: { days: RangeDays; label: string; prevLabel: string; lead: string }[] = [
  { days: 7, label: "7 hari", prevLabel: "7 hari sebelumnya", lead: "7 hari terakhir" },
  { days: 30, label: "30 hari", prevLabel: "30 hari sebelumnya", lead: "30 hari terakhir" },
  { days: 90, label: "90 hari", prevLabel: "90 hari sebelumnya", lead: "90 hari terakhir" },
  { days: 365, label: "12 bulan", prevLabel: "12 bulan sebelumnya", lead: "12 bulan terakhir" },
];

/* ---------- Format angka ---------- */

const dec = (n: number, digits: number) => n.toLocaleString("id-ID", { maximumFractionDigits: digits, minimumFractionDigits: 0 });

/** Rupiah ringkas: "Rp 40,9 jt", "Rp 850 rb", "Rp 1,2 M". */
export function rupiahShort(n: number, withRp = true) {
  const a = Math.abs(n);
  let s: string;
  if (a >= 1e9) s = `${dec(n / 1e9, a >= 1e10 ? 1 : 2)} M`;
  else if (a >= 1e6) s = `${dec(n / 1e6, a >= 1e8 ? 0 : 1)} jt`;
  else if (a >= 1e3) s = `${dec(n / 1e3, 0)} rb`;
  else s = dec(n, 0);
  return withRp ? `Rp ${s}` : s;
}

/** Label sumbu Rupiah: "0", "500 rb", "2 jt", "2,5 jt". */
export const axisRupiah = (n: number) => (n === 0 ? "0" : rupiahShort(n, false));

export const num = (n: number) => n.toLocaleString("id-ID");

export const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);

/** "56%", "0,8%", "<0,1%" */
export function pctLabel(p: number) {
  if (p > 0 && p < 0.1) return "<0,1%";
  return `${dec(p, p < 10 ? 1 : 0)}%`;
}

/** Skala sumbu Y yang rapi: kelipatan 1, 2, 2,5, atau 5 x 10^k. */
export function niceTicks(max: number, count = 4) {
  if (max <= 0) return { top: 1_000_000, ticks: [0, 250_000, 500_000, 750_000, 1_000_000] };
  const raw = max / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow;
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(v);
  return { top, ticks };
}

/* ---------- Tanggal (kunci YYYY-MM-DD, tanpa geser zona waktu) ---------- */

const fromKey = (key: string) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d || 1));
};
const fmt = (key: string, o: Intl.DateTimeFormatOptions) => fromKey(key).toLocaleDateString("id-ID", { ...o, timeZone: "UTC" }).replace(".", "");

/** "25 Nov" */
export const keyDayMonth = (key: string) => fmt(key, { day: "numeric", month: "short" });
/** "Rabu, 25 Nov 2026" */
export const keyDayLong = (key: string) => fmt(key, { weekday: "long", day: "numeric", month: "short", year: "numeric" });
/** "Nov" */
export const keyMonthShort = (key: string) => fmt(key, { month: "short" });
/** "November 2026" */
export const keyMonthLong = (key: string) => fmt(key, { month: "long", year: "numeric" });
/** "25 Nov 2026" */
export const keyDate = (key: string) => fmt(key, { day: "numeric", month: "short", year: "numeric" });

/** Hari ini di WIB sebagai YYYY-MM-DD. */
export function todayKey() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}
export function addDays(key: string, n: number) {
  const d = fromKey(key);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Rentang periode sekarang dan periode pembanding, sama dengan aturan report.ts. */
export function periodOf(days: number, today = todayKey()) {
  if (days === 365) {
    // 12 bulan kalender: dari tanggal 1, sebelas bulan lalu, sampai hari ini
    const [y, m] = today.split("-").map(Number);
    const first = (yy: number, mm: number) => new Date(Date.UTC(yy, mm - 1, 1)).toISOString().slice(0, 10);
    const start = first(y, m - 11);
    const prevStart = first(y, m - 23);
    return { start, end: today, prevStart, prevEnd: addDays(start, -1) };
  }
  const start = addDays(today, -(days - 1));
  return { start, end: today, prevStart: addDays(start, -days), prevEnd: addDays(start, -1) };
}

export const PAYMENT: Record<PaymentMethod, { label: string; color: string }> = {
  // Warna kategori tetap per metode (bukan per peringkat), sudah divalidasi untuk buta warna.
  va: { label: "Virtual account", color: "#237a56" },
  qris: { label: "QRIS", color: "#4a63c9" },
  tempo: { label: "Tempo 14 hari", color: "#b8862b" },
};
