import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { LoadState, Meter, ProductPhoto } from "../../components/ui";
import { api } from "../../lib/api";
import { dateOnlyShort, rupiah, timeHM } from "../../lib/format";
import {
  keyDate,
  keyDayLong,
  keyMonthLong,
  num,
  PAYMENT,
  pct,
  pctLabel,
  periodOf,
  RANGES,
  rupiahShort,
  type RangeDays,
  type Report,
  type ReportTotals,
} from "./Laporan/data";
import { RevenueChart } from "./Laporan/RevenueChart";
import { FilterChip } from "./shared";

/** Tab Laporan: ringkasan penjualan per rentang waktu dari GET /api/admin/report. */
export function LaporanTab() {
  const [params, setParams] = useSearchParams();
  const raw = Number(params.get("range"));
  const range = RANGES.find((r) => r.days === raw) ?? RANGES[1];

  const report = useQuery({
    queryKey: ["admin", "report", range.days],
    queryFn: () => api.get<Report>(`/admin/report?days=${range.days}`),
    placeholderData: keepPreviousData,
  });

  const setRange = (d: RangeDays) => {
    const next = new URLSearchParams(params);
    next.set("tab", "laporan");
    next.set("range", String(d));
    setParams(next, { replace: true });
  };

  const period = periodOf(range.days);
  const data = report.data;
  // Data rentang sebelumnya ditahan (redup) sampai rentang baru selesai dimuat.
  const stale = report.isPlaceholderData;

  return (
    <div className="lp">
      <div className="lp-print-head">
        <strong>Laporan penjualan DentaStok</strong>
        <span>
          {range.lead}, {keyDate(period.start)} sampai {keyDate(period.end)}. Dicetak {keyDate(period.end)} pukul {timeHM(new Date().toISOString())} WIB.
        </span>
      </div>

      <div className="gd-toolbar lp-toolbar">
        <div className="lp-toolbar__left">
          <div className="gd-filters" role="group" aria-label="Rentang laporan">
            {RANGES.map((r) => (
              <FilterChip key={r.days} active={range.days === r.days} onClick={() => setRange(r.days)} label={r.label} />
            ))}
          </div>
          <p className="lp-period" aria-live="polite">
            {keyDate(period.start)} sampai {keyDate(period.end)}
            <span className="lp-period__sep" aria-hidden="true">
              ·
            </span>
            dibanding {range.prevLabel}
          </p>
        </div>
        <button type="button" className="btn btn--sm btn--secondary lp-print" onClick={() => window.print()} disabled={!data || stale}>
          <PrinterIcon />
          Cetak laporan
        </button>
      </div>

      {report.error && !data ? (
        <LoadState error={report.error} />
      ) : !data ? (
        <Skeleton />
      ) : (
        <div className={"lp-body" + (stale ? " is-stale" : "")} aria-busy={stale}>
          <Kpis data={data} prevLabel={range.prevLabel} />

          {data.totals.orders === 0 ? (
            <div className="panel gd-empty lp-empty">
              <strong>Belum ada penjualan dalam {range.lead}</strong>
              <span>Grafik dan peringkat produk muncul setelah ada pesanan yang tidak dibatalkan. Coba pilih rentang yang lebih panjang.</span>
            </div>
          ) : (
            <>
              <Card
                title={data.granularity === "bulan" ? "Omzet per bulan" : "Omzet per hari"}
                sub={`${rupiah(data.totals.revenue)} dari ${num(data.totals.orders)} pesanan. Pesanan dibatalkan tidak dihitung.`}
                className="lp-card--chart"
              >
                <RevenueChart series={data.series} monthly={data.granularity === "bulan"} />
              </Card>

              <div className="lp-grid">
                <TopProducts data={data} />
                <Categories data={data} />
                <TopCustomers data={data} />
                <div className="lp-col">
                  <Payments data={data} />
                  <Notes data={data} />
                </div>
              </div>
            </>
          )}

          <LowStock data={data} />
        </div>
      )}
    </div>
  );
}

/* ---------- KPI ---------- */

type KpiKey = keyof ReportTotals;
const KPIS: { key: KpiKey; label: string; money?: boolean }[] = [
  { key: "revenue", label: "Omzet", money: true },
  { key: "orders", label: "Jumlah pesanan" },
  { key: "averageOrder", label: "Rata-rata per pesanan", money: true },
  { key: "units", label: "Barang terjual" },
  { key: "customers", label: "Pelanggan aktif" },
];

function Kpis({ data, prevLabel }: { data: Report; prevLabel: string }) {
  return (
    <ul className="lp-kpis" aria-label="Ringkasan">
      {KPIS.map((k) => {
        const cur = data.totals[k.key];
        const prev = data.previous[k.key];
        return (
          <li key={k.key} className="panel lp-kpi" data-kpi={k.key}>
            <span className="lp-kpi__label">{k.label}</span>
            <strong className="lp-kpi__value" title={k.money ? rupiah(cur) : undefined}>
              {k.money ? rupiahShort(cur) : num(cur)}
            </strong>
            {k.money && <span className="lp-kpi__exact mono">{rupiah(cur)}</span>}
            <Delta cur={cur} prev={prev} prevLabel={prevLabel} money={!!k.money} />
            {k.key === "orders" && (
              <Link className="lp-kpi__cancel" to={`/gudang?tab=pesanan&status=dibatalkan`}>
                {data.totals.cancelled
                  ? `${num(data.totals.cancelled)} dibatalkan, tidak dihitung`
                  : "Tidak ada pesanan dibatalkan"}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Perubahan dibanding periode sebelumnya: panah, persen, dan kata (tidak hanya warna). Naik selalu baik di sini. */
function Delta({ cur, prev, prevLabel, money }: { cur: number; prev: number; prevLabel: string; money: boolean }) {
  const prevText = money ? rupiah(prev) : num(prev);
  if (prev === 0) {
    return (
      <span className="lp-delta is-none">
        <span className="lp-delta__vs">Belum ada data {prevLabel}</span>
      </span>
    );
  }
  const change = ((cur - prev) / prev) * 100;
  const dir = Math.abs(change) < 0.05 ? "flat" : change > 0 ? "up" : "down";
  const word = dir === "up" ? "Naik" : dir === "down" ? "Turun" : "Sama";
  return (
    <span className={`lp-delta is-${dir}`} title={`${prevLabel}: ${prevText}`}>
      <span className="lp-delta__pill">
        <DeltaArrow dir={dir} />
        <span className="sr-only">{word} </span>
        {dir === "flat" ? "0%" : `${change > 0 ? "+" : "-"}${pctLabel(Math.abs(change))}`}
      </span>
      <span className="lp-delta__vs">vs {prevLabel}</span>
    </span>
  );
}

function DeltaArrow({ dir }: { dir: "up" | "down" | "flat" }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      {dir === "flat" ? (
        <path d="M2 6h8M7 3l3 3-3 3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path
          d={dir === "up" ? "M6 10V2M2.5 5.5 6 2l3.5 3.5" : "M6 2v8M2.5 6.5 6 10l3.5-3.5"}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

/* ---------- Kartu ---------- */

function Card({ title, sub, action, className = "", children }: { title: string; sub?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={"panel lp-card " + className} aria-label={title}>
      <header className="lp-card__head">
        <div>
          <h2 className="lp-card__title">{title}</h2>
          {sub && <p className="lp-card__sub">{sub}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function InlineBar({ value, max }: { value: number; max: number }) {
  return (
    <span className="lp-ibar" aria-hidden="true">
      <i style={{ width: `${max > 0 ? Math.max(2, (value / max) * 100) : 0}%` }} />
    </span>
  );
}

function TopProducts({ data }: { data: Report }) {
  const max = Math.max(0, ...data.topProducts.map((p) => p.revenue));
  return (
    <Card title="Produk terlaris" sub="Lima produk dengan omzet tertinggi" className="lp-card--products">
      <table className="lp-table lp-table--products">
        <thead>
          <tr>
            <th scope="col">Produk</th>
            <th scope="col" className="r">
              Terjual
            </th>
            <th scope="col" className="r">
              Omzet
            </th>
          </tr>
        </thead>
        <tbody>
          {data.topProducts.map((p, i) => (
            <tr key={p.productId}>
              <th scope="row">
                <div className="lp-prod">
                  <span className="lp-rank mono">{i + 1}</span>
                  <ProductPhoto photo={p.photo} className="lp-prod__photo" />
                  <span className="lp-prod__text">
                    <Link to={`/produk/${encodeURIComponent(p.code)}`} className="lp-prod__name">
                      {p.name}
                    </Link>
                    <span className="mono lp-prod__code">{p.code}</span>
                  </span>
                </div>
              </th>
              <td className="r" data-label="Terjual">
                <span>
                  <span className="mono">{num(p.units)}</span> <span className="lp-unit">{p.unit}</span>
                </span>
              </td>
              <td className="r lp-money" data-label="Omzet">
                <span className="mono">{rupiah(p.revenue)}</span>
                <InlineBar value={p.revenue} max={max} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function Categories({ data }: { data: Report }) {
  const whole = data.byCategory.reduce((s, c) => s + c.revenue, 0);
  const max = Math.max(0, ...data.byCategory.map((c) => c.revenue));
  return (
    <Card title="Omzet per kategori" sub="Nilai barang terjual, tanpa ongkir dan diskon" className="lp-card--cats">
      <ul className="lp-hbars">
        {data.byCategory.map((c) => {
          const share = pct(c.revenue, whole);
          return (
            <li key={c.slug} className="lp-hbar">
              <span className="lp-hbar__name">{c.name}</span>
              <span className="lp-hbar__track" aria-hidden="true">
                <i style={{ width: `${max > 0 ? Math.max(1, (c.revenue / max) * 100) : 0}%` }} />
              </span>
              <span className="lp-hbar__fig">
                <span className="mono">{rupiahShort(c.revenue)}</span>
                <span className="lp-hbar__share mono">{pctLabel(share)}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function TopCustomers({ data }: { data: Report }) {
  const max = Math.max(0, ...data.topCustomers.map((c) => c.revenue));
  return (
    <Card title="Pelanggan teratas" sub="Lab dan klinik dengan belanja terbesar" className="lp-card--customers">
      <table className="lp-table lp-table--customers">
        <thead>
          <tr>
            <th scope="col">Lab</th>
            <th scope="col" className="r">
              Pesanan
            </th>
            <th scope="col" className="r">
              Belanja
            </th>
          </tr>
        </thead>
        <tbody>
          {data.topCustomers.map((c, i) => (
            <tr key={c.name}>
              <th scope="row">
                <div className="lp-prod">
                  <span className="lp-rank mono">{i + 1}</span>
                  <span className="lp-prod__text">
                    <strong className="lp-prod__name">{c.name}</strong>
                    <span className="lp-prod__code">{c.city}</span>
                  </span>
                </div>
              </th>
              <td className="r" data-label="Pesanan">
                <span className="mono">{num(c.orders)}</span>
              </td>
              <td className="r lp-money" data-label="Belanja">
                <span className="mono">{rupiah(c.revenue)}</span>
                <InlineBar value={c.revenue} max={max} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function Payments({ data }: { data: Report }) {
  const whole = data.byPayment.reduce((s, p) => s + p.revenue, 0);
  return (
    <Card title="Metode pembayaran" sub="Bagian dari omzet" className="lp-card--pay">
      <div className="lp-seg" role="img" aria-label={data.byPayment.map((p) => `${PAYMENT[p.method].label} ${pctLabel(pct(p.revenue, whole))}`).join(", ")}>
        {data.byPayment.map((p) =>
          p.revenue > 0 ? <i key={p.method} style={{ flexGrow: p.revenue, background: PAYMENT[p.method].color }} title={`${PAYMENT[p.method].label}: ${pctLabel(pct(p.revenue, whole))}`} /> : null,
        )}
      </div>
      <ul className="lp-pay">
        {data.byPayment.map((p) => (
          <li key={p.method} className="lp-pay__row">
            <span className="lp-swatch" style={{ background: PAYMENT[p.method].color }} aria-hidden="true" />
            <span className="lp-pay__name">
              {PAYMENT[p.method].label}
              <span className="lp-pay__orders">{num(p.orders)} pesanan</span>
            </span>
            <span className="lp-pay__fig">
              <span className="mono">{rupiah(p.revenue)}</span>
              <span className="lp-hbar__share mono">{pctLabel(pct(p.revenue, whole))}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Catatan singkat periode: diskon, rata-rata per hari atau bulan, dan puncak penjualan. */
function Notes({ data }: { data: Report }) {
  const monthly = data.granularity === "bulan";
  const peak = data.series.reduce((m, p) => (p.revenue > m.revenue ? p : m), data.series[0]);
  const perBucket = data.series.length ? data.totals.revenue / data.series.length : 0;
  return (
    <Card title="Catatan periode" className="lp-card--notes">
      <dl className="lp-notes">
        <div>
          <dt>Rata-rata omzet per {monthly ? "bulan" : "hari"}</dt>
          <dd className="mono">{rupiah(perBucket)}</dd>
        </div>
        <div>
          <dt>{monthly ? "Bulan" : "Hari"} tersibuk</dt>
          <dd>
            <span className="mono">{rupiah(peak.revenue)}</span>
            <span className="lp-notes__sub">
              {monthly ? keyMonthLong(peak.date) : keyDayLong(peak.date)}, {num(peak.orders)} pesanan
            </span>
          </dd>
        </div>
        <div>
          <dt>Diskon langganan diberikan</dt>
          <dd className="mono">{rupiah(data.totals.discount)}</dd>
        </div>
      </dl>
    </Card>
  );
}

function LowStock({ data }: { data: Report }) {
  return (
    <Card
      title="Stok perlu diisi"
      sub="Produk aktif dengan stok 6 atau kurang"
      className="lp-card--stock"
      action={
        <Link to="/gudang?tab=produk" className="btn btn--sm btn--secondary lp-card__action">
          Kelola di tab Produk
          <img src="/icons/arrow-ink.svg" width={16} height={16} alt="" />
        </Link>
      }
    >
      {data.lowStock.length === 0 ? (
        <p className="lp-none">Semua stok aman. Tidak ada produk yang menipis.</p>
      ) : (
        <table className="lp-table lp-table--stock">
          <thead>
            <tr>
              <th scope="col">Produk</th>
              <th scope="col">Stok</th>
              <th scope="col">Jadwal masuk</th>
              <th scope="col" className="r">
                Lab menunggu
              </th>
            </tr>
          </thead>
          <tbody>
            {data.lowStock.map((p) => {
              const out = p.stock <= 0;
              return (
                <tr key={p.id}>
                  <th scope="row">
                    <span className="lp-prod__text">
                      <Link to="/gudang?tab=produk" className="lp-prod__name">
                        {p.name}
                      </Link>
                      <span className="mono lp-prod__code">{p.code}</span>
                    </span>
                  </th>
                  <td data-label="Stok">
                    <span className={"stock" + (out ? " stock--out" : " stock--low")}>
                      <Meter stock={p.stock} restockDate={p.restockDate} />
                      {out ? "Habis" : `Sisa ${num(p.stock)} ${p.unit}`}
                    </span>
                  </td>
                  <td data-label="Jadwal masuk">
                    {p.restockDate ? dateOnlyShort(p.restockDate) : <span className="lp-muted">Belum dijadwalkan</span>}
                  </td>
                  <td className="r" data-label="Lab menunggu">
                    {p.alerts > 0 ? <span className="gd-alert">{num(p.alerts)} lab minta dikabari</span> : <span className="lp-muted">Belum ada</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Card>
  );
}

/* ---------- Kerangka saat memuat ---------- */

function Skeleton() {
  return (
    <div className="lp-body" aria-busy="true" aria-label="Memuat laporan">
      <span className="sr-only">Memuat laporan...</span>
      <ul className="lp-kpis" aria-hidden="true">
        {KPIS.map((k) => (
          <li key={k.key} className="panel lp-kpi">
            <i className="lp-skel" style={{ width: "55%", height: 12 }} />
            <i className="lp-skel" style={{ width: "70%", height: 28 }} />
            <i className="lp-skel" style={{ width: "45%", height: 12 }} />
          </li>
        ))}
      </ul>
      <div className="panel lp-card" aria-hidden="true">
        <i className="lp-skel" style={{ width: 160, height: 16 }} />
        <i className="lp-skel" style={{ width: "100%", height: 260, marginTop: 20 }} />
      </div>
      <div className="lp-grid" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="panel lp-card">
            <i className="lp-skel" style={{ width: 140, height: 16 }} />
            {[0, 1, 2, 3].map((j) => (
              <i key={j} className="lp-skel" style={{ width: "100%", height: 22, marginTop: 16 }} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function PrinterIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
      <path d="M4.5 6V2h7v4" />
      <rect x="1.75" y="6" width="12.5" height="5.5" rx="1.25" />
      <path d="M4.5 9.5h7V14h-7z" fill="#fff" />
    </svg>
  );
}
