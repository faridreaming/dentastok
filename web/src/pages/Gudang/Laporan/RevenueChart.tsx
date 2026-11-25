import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import { rupiah } from "../../../lib/format";
import { axisRupiah, keyDayLong, keyDayMonth, keyMonthLong, keyMonthShort, niceTicks, num, rupiahShort, type ReportPoint } from "./data";

const PLOT_H = 232;
const TOP = 28; // ruang label nilai tertinggi
const BOTTOM = 30; // pita label sumbu X
const RIGHT = 4;
const TIP_W = 184;
const PRINT_W = 700;

/**
 * Kolom omzet per hari (7/30/90 hari) atau per bulan (12 bulan), SVG langsung di React.
 * Satu seri, warna brand. Arahkan kursor atau fokus lalu pakai panah kiri/kanan untuk tooltip.
 */
export function RevenueChart({ series, monthly }: { series: ReportPoint[]; monthly: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const [measured, setWidth] = useState(0);
  // Saat mencetak, grafik digambar ulang selebar kertas A4 (SVG lalu diskalakan ke 100% lewat viewBox).
  const [printing, setPrinting] = useState(false);
  const width = printing ? PRINT_W : measured;
  const [active, setActive] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  const [tipW, setTipW] = useState(TIP_W);
  const liveId = useId();

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);

  // Data baru (rentang berganti): tooltip lama tidak berlaku lagi.
  useEffect(() => setActive((a) => (a !== null && a >= series.length ? null : a)), [series.length]);
  useLayoutEffect(() => {
    if (tip.current) setTipW(tip.current.offsetWidth);
  }, [active]);

  const n = series.length;
  const max = Math.max(0, ...series.map((p) => p.revenue));
  const { top, ticks } = niceTicks(max);
  const narrow = width < 560;
  const left = narrow ? 40 : 52;
  const plotW = Math.max(0, width - left - RIGHT);
  const band = n ? plotW / n : 0;
  const barW = band >= 6 ? Math.min(24, Math.max(3, band * (n > 40 ? 0.72 : 0.62))) : Math.max(1, band - 1);
  const y = (v: number) => TOP + PLOT_H - (v / top) * PLOT_H;
  const cx = (i: number) => left + band * i + band / 2;
  const peak = max > 0 ? series.findIndex((p) => p.revenue === max) : -1;

  // Label sumbu X secukupnya, dihitung mundur dari periode terbaru supaya hari ini selalu berlabel.
  const minGap = monthly ? (narrow ? 34 : 40) : 60;
  const step = Math.max(1, Math.ceil(minGap / Math.max(band, 1)));
  const xLabel = (p: ReportPoint) => (monthly ? keyMonthShort(p.date) : keyDayMonth(p.date));
  const longLabel = (p: ReportPoint) => (monthly ? keyMonthLong(p.date) : keyDayLong(p.date));

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!n) return;
    const cur = active ?? n - 1;
    let next = -1;
    if (e.key === "ArrowRight") next = Math.min(n - 1, cur + 1);
    else if (e.key === "ArrowLeft") next = Math.max(0, cur - 1);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    else if (e.key === "Escape") {
      setActive(null);
      return;
    }
    if (next < 0) return;
    e.preventDefault();
    setActive(next);
  };

  const a = active !== null ? series[active] : null;
  const tipLeft = active !== null ? Math.min(Math.max(cx(active) - tipW / 2, 0), Math.max(0, width - tipW)) : 0;
  const unit = monthly ? "bulan" : "hari";

  return (
    <div className="lp-chart">
      <div
        ref={wrap}
        className={"lp-chart__plot" + (focused ? " is-focused" : "")}
        tabIndex={0}
        role="group"
        aria-roledescription="grafik"
        aria-label={`Grafik omzet per ${unit}, ${n} ${unit}. Tekan panah kiri atau kanan untuk membaca tiap ${unit}.`}
        aria-describedby={liveId}
        onKeyDown={onKey}
        onFocus={() => {
          setFocused(true);
          setActive((cur) => cur ?? n - 1);
        }}
        onBlur={() => {
          setFocused(false);
          setActive(null);
        }}
        onPointerLeave={() => !focused && setActive(null)}
        style={{ height: TOP + PLOT_H + BOTTOM }}
      >
        {width > 0 && (
          <svg width={width} height={TOP + PLOT_H + BOTTOM} viewBox={`0 0 ${width} ${TOP + PLOT_H + BOTTOM}`} aria-hidden="true" className="lp-chart__svg">
            {/* Garis bantu tipis dan label sumbu Y */}
            {ticks.map((t) => (
              <g key={t}>
                <line x1={left} x2={width - RIGHT} y1={y(t)} y2={y(t)} className={t === 0 ? "lp-axis" : "lp-gridline"} />
                <text x={left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="lp-tick">
                  {axisRupiah(t)}
                </text>
              </g>
            ))}

            {/* Pita sorot di belakang kolom aktif */}
            {active !== null && <rect x={left + band * active} y={TOP - 8} width={band} height={PLOT_H + 8} className="lp-band" />}

            {series.map((p, i) => {
              if (p.revenue <= 0) return null;
              const h = Math.max(1, (p.revenue / top) * PLOT_H);
              const x = cx(i) - barW / 2;
              const r = Math.min(4, barW / 2, h);
              const y0 = TOP + PLOT_H;
              const d = `M${x},${y0} V${y0 - h + r} Q${x},${y0 - h} ${x + r},${y0 - h} H${x + barW - r} Q${x + barW},${y0 - h} ${x + barW},${y0 - h + r} V${y0} Z`;
              return <path key={p.date} d={d} className={"lp-bar" + (i === active ? " is-active" : "")} />;
            })}

            {/* Satu label langsung: nilai tertinggi */}
            {peak >= 0 && (
              <text
                x={Math.min(Math.max(cx(peak), left + 30), width - RIGHT - 30)}
                y={y(max) - 8}
                textAnchor="middle"
                className="lp-peak"
              >
                {rupiahShort(max)}
              </text>
            )}

            {/* Label sumbu X */}
            {series.map((p, i) =>
              (n - 1 - i) % step === 0 ? (
                <text
                  key={p.date}
                  x={Math.min(Math.max(cx(i), left + 16), width - RIGHT - 18)}
                  y={TOP + PLOT_H + 20}
                  textAnchor="middle"
                  className={"lp-tick" + (i === active ? " is-active" : "")}
                >
                  {xLabel(p)}
                </text>
              ) : null,
            )}

            {/* Area sentuh: satu pita penuh per periode, lebih besar dari kolomnya */}
            {series.map((p, i) => (
              <rect
                key={p.date}
                x={left + band * i}
                y={0}
                width={band}
                height={TOP + PLOT_H + BOTTOM}
                fill="transparent"
                onPointerEnter={() => setActive(i)}
                onPointerMove={() => active !== i && setActive(i)}
              />
            ))}
          </svg>
        )}

        {a && (
          <div ref={tip} className="lp-tip" style={{ left: tipLeft }} aria-hidden="true">
            <span className="lp-tip__date">{longLabel(a)}</span>
            <strong className="lp-tip__value">{rupiah(a.revenue)}</strong>
            <span className="lp-tip__sub">
              <i className="lp-key" />
              {a.orders ? `${num(a.orders)} pesanan` : "Tidak ada pesanan"}
            </span>
          </div>
        )}
      </div>
      <p id={liveId} className="sr-only" aria-live="polite">
        {a ? `${longLabel(a)}: omzet ${rupiah(a.revenue)}, ${num(a.orders)} pesanan.` : ""}
      </p>

      <details className="lp-data">
        <summary>Lihat data per {unit}</summary>
        <div className="lp-data__scroll">
          <table className="lp-data__table">
            <thead>
              <tr>
                <th scope="col">{monthly ? "Bulan" : "Tanggal"}</th>
                <th scope="col" className="r">
                  Pesanan
                </th>
                <th scope="col" className="r">
                  Omzet
                </th>
              </tr>
            </thead>
            <tbody>
              {[...series].reverse().map((p) => (
                <tr key={p.date}>
                  <th scope="row">{longLabel(p)}</th>
                  <td className="r mono">{num(p.orders)}</td>
                  <td className="r mono">{rupiah(p.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
