import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type KeyboardEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Layout } from "../components/Layout";
import { useToast } from "../components/Toast";
import { Icon, LoadState, ProductPhoto } from "../components/ui";
import { api, type Order, type OrderStatus } from "../lib/api";
import { dateShort, dayMonth, paymentLabel, rupiah } from "../lib/format";
import { CancelDialog, cancelledText } from "./Riwayat/CancelDialog";

type Filter = "semua" | "diproses" | "dikirim" | "selesai" | "dibatalkan";

interface OrdersData {
  counts: Record<Exclude<Filter, "dibatalkan">, number>;
  orders: Order[];
}

const TABS: { key: Filter; label: string }[] = [
  { key: "semua", label: "Semua" },
  { key: "diproses", label: "Diproses" },
  { key: "dikirim", label: "Dikirim" },
  { key: "selesai", label: "Selesai" },
  { key: "dibatalkan", label: "Dibatalkan" },
];

const STATUS_LABEL: Record<OrderStatus, string> = {
  diproses: "Diproses",
  dikirim: "Dikirim",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};
const STATUS_CLASS: Record<OrderStatus, string> = {
  diproses: "status--proc",
  dikirim: "status--sent",
  selesai: "status--done",
  dibatalkan: "status--cancel",
};

const EMPTY_TEXT: Record<Filter, string> = {
  semua: "Belum ada pesanan. Pesanan pertama Anda akan muncul di sini.",
  diproses: "Tidak ada pesanan yang sedang diproses.",
  dikirim: "Tidak ada pesanan yang sedang dikirim.",
  selesai: "Belum ada pesanan yang selesai.",
  dibatalkan: "Tidak ada pesanan yang dibatalkan.",
};

const nbsp = (s: string) => s.replace(/ /g, " ");

export function Riwayat() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("status") ?? "";
  const filter: Filter = (TABS.some((t) => t.key === raw) ? raw : "semua") as Filter;
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const orders = useQuery({
    queryKey: ["orders", "list", filter],
    queryFn: () => api.get<OrdersData>(`/orders${filter === "semua" ? "" : `?status=${filter}`}`),
    placeholderData: keepPreviousData,
  });
  const d = orders.data;

  // API tidak mengirim jumlah pesanan dibatalkan; hitung dari selisihnya.
  const counts: Record<Filter, number> | null = d
    ? { ...d.counts, dibatalkan: Math.max(0, d.counts.semua - d.counts.diproses - d.counts.dikirim - d.counts.selesai) }
    : null;
  // Tab "Dibatalkan" hanya muncul bila memang ada pesanan yang dibatalkan.
  const tabs = TABS.filter((t) => t.key !== "dibatalkan" || filter === "dibatalkan" || (counts?.dibatalkan ?? 0) > 0);

  const select = (f: Filter, focus = false) => {
    setParams(f === "semua" ? {} : { status: f }, { replace: true });
    if (focus) tabRefs.current[tabs.findIndex((t) => t.key === f)]?.focus();
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let next = -1;
    if (e.key === "ArrowRight") next = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    if (next >= 0) {
      e.preventDefault();
      select(tabs[next].key, true);
    }
  };

  const shown = d?.orders ?? [];

  return (
    <Layout page="riwayat" title="Riwayat pesanan" activeLink="riwayat">
      <main className="wrap page history">
        <div className="history__head">
          <h1 className="history__title">Riwayat pesanan</h1>
          <p className="history__lead">Pesan ulang bahan yang sama tanpa mencari dan mengetik ulang daftar belanja.</p>
        </div>

        <div className="tabs" role="tablist" aria-label="Status pesanan">
          {tabs.map((t, i) => {
            const on = t.key === filter;
            return (
              <button
                key={t.key}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                className={"tab" + (on ? " is-active" : "")}
                type="button"
                role="tab"
                id={`tab-${t.key}`}
                aria-selected={on}
                aria-controls="daftar-pesanan"
                tabIndex={on ? 0 : -1}
                onClick={() => select(t.key)}
                onKeyDown={(e) => onKey(e, i)}
              >
                <span className="tab__label">
                  {t.label}
                  <span className="tab__count">{counts ? counts[t.key] : " "}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div
          className="orders"
          id="daftar-pesanan"
          role="tabpanel"
          aria-labelledby={`tab-${filter}`}
          aria-busy={orders.isFetching || undefined}
        >
          {!d && <LoadState error={orders.error} label="Memuat riwayat pesanan" />}
          {d && orders.error && <LoadState error={orders.error} />}
          {d && shown.map((o) => <OrderCard key={o.id} order={o} />)}
          {d && !orders.isPlaceholderData && shown.length === 0 && (
            <p className="panel orders__empty">
              {EMPTY_TEXT[filter]}{" "}
              {filter === "semua" && (
                <Link className="link-underline" to="/katalog">
                  Lihat katalog
                </Link>
              )}
            </p>
          )}
        </div>
      </main>
    </Layout>
  );
}

/** Perkiraan lama pengiriman dalam hari, dibaca dari teks estimasi metode kirim. */
function etaDays(eta: string) {
  if (/hari ini/i.test(eta)) return 0;
  if (/besok/i.test(eta)) return 1;
  const nums = eta.match(/\d+/g);
  return nums ? Number(nums[nums.length - 1]) : 2;
}

function addDays(isoDate: string, days: number) {
  return new Date(new Date(isoDate).getTime() + days * 86_400_000).toISOString();
}

function OrderCard({ order: o }: { order: Order }) {
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const [cancelOpen, setCancelOpen] = useState(false);
  const headId = `inv-${o.id}`;
  const visible = o.items.length > 4 ? o.items.slice(0, 3) : o.items;
  const more = o.items.length - visible.length;
  const unreviewed = o.items.filter((i) => i.reviewId === null).length;

  const reorder = useMutation({
    mutationFn: () => api.post<{ added: string[]; skipped: string[] }>(`/orders/${o.id}/reorder`),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["cart"] });
      if (!r.added.length) {
        toast(`Semua produk di ${o.invoiceNo} sedang habis`);
        return;
      }
      const addedText = r.added.length === 1 ? `${r.added[0]} masuk ke keranjang` : `${r.added.length} produk masuk ke keranjang`;
      toast(r.skipped.length ? `${addedText}. Sedang habis: ${r.skipped.join(", ")}` : addedText);
      navigate("/keranjang");
    },
    onError: (err) => toast(err.message),
  });

  const track = o.status === "diproses" || o.status === "dikirim";
  const packedAt = o.paidAt ?? o.createdAt;
  const arriveAt = addDays(o.shippedAt ?? packedAt, etaDays(o.shipping.eta) + (o.shippedAt ? 0 : 1));

  return (
    <article className="panel order" data-status={o.status} aria-labelledby={headId}>
      <div className="order__head">
        <div className="order__id">
          <h2 className="mono" id={headId}>
            {o.invoiceNo}
          </h2>
          <p>
            {dateShort(o.createdAt)}
            {"  ·  "}
            {o.productCount} produk{"  ·  "}
            {nbsp(rupiah(o.total))}
          </p>
        </div>
        <span className={"status " + STATUS_CLASS[o.status]}>{STATUS_LABEL[o.status]}</span>
      </div>
      <div className="order__body">
        <div className="order__items">
          {visible.map((i) => (
            <ProductPhoto key={i.productId} photo={i.photo} alt={i.shortName} />
          ))}
          {more > 0 && (
            <span className="order__more" role="img" aria-label={`${more} produk lain`}>
              +{more}
            </span>
          )}
        </div>

        {track ? (
          <div className="track">
            <ol className="track__steps" aria-label="Status pengiriman">
              <li className="is-done">
                <strong>Dikemas</strong>
                <span>{dayMonth(packedAt)}</span>
              </li>
              <li className={o.status === "dikirim" ? "is-done" : undefined}>
                <strong>Dikirim</strong>
                <span>{o.shippedAt ? dayMonth(o.shippedAt) : "menunggu"}</span>
              </li>
              <li>
                <strong>Tiba</strong>
                <span>{dayMonth(arriveAt)}, estimasi</span>
              </li>
            </ol>
            <p className="track__resi mono">{o.resi ?? `${o.shipping.name}, resi menyusul`}</p>
          </div>
        ) : o.status === "selesai" ? (
          <p className="order__note">{`Diterima ${dateShort(o.deliveredAt)}${o.receivedBy ? ` oleh ${o.receivedBy}` : ""}`}</p>
        ) : (
          <div className="order__note order__note--cancel">
            <p>{cancelledText(o)}</p>
            <p>
              {o.payment.method === "tempo"
                ? "Tagihan tempo ikut dibatalkan."
                : `Dana ${nbsp(rupiah(o.total))} dikembalikan ke ${paymentLabel(o.payment).replace(/^Virtual account/, "virtual account")}.`}
            </p>
          </div>
        )}

        <div className="order__actions">
          {o.status === "diproses" && (
            <button className="order__cancel" type="button" onClick={() => setCancelOpen(true)} aria-haspopup="dialog">
              Batalkan pesanan<span className="sr-only"> {o.invoiceNo}</span>
            </button>
          )}
          {o.status === "selesai" &&
            (unreviewed > 0 ? (
              <Link className="btn btn--secondary" to={`/ulasan/${o.id}`}>
                <Icon name="camera" />
                Beri ulasan
              </Link>
            ) : (
              <span className="order__reviewed">
                <Icon name="check-green" />
                Sudah diulas
              </span>
            ))}
          <a className="btn btn--secondary" href={`/api/orders/${o.id}/faktur`} target="_blank" rel="noopener">
            <Icon name="doc" />
            Unduh faktur
          </a>
          <button
            className="btn btn--primary"
            type="button"
            data-order-focus={o.id}
            onClick={() => reorder.mutate()}
            disabled={reorder.isPending}
            aria-busy={reorder.isPending || undefined}
          >
            <Icon name="repeat" />
            Pesan ulang
          </button>
        </div>
      </div>
      <CancelDialog order={o} open={cancelOpen} onClose={() => setCancelOpen(false)} />
    </article>
  );
}
