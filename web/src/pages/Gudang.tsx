import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useSearchParams } from "react-router";
import { Layout } from "../components/Layout";
import { useToast } from "../components/Toast";
import { LoadState, StockStatus } from "../components/ui";
import { api, type OrderStatus, type Product } from "../lib/api";
import { dateShort, rupiah, stockInfo, timeHM } from "../lib/format";

/* ---------- Tipe data panel gudang (server/src/routes/admin.ts) ---------- */

interface AdminOrder {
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
}
interface AdminOrders {
  counts: Partial<Record<OrderStatus, number>>;
  orders: AdminOrder[];
}
type AdminProduct = Product & { alertCount: number };
interface AdminReview {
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

type Tab = "pesanan" | "stok" | "ulasan";
const TABS: { id: Tab; label: string }[] = [
  { id: "pesanan", label: "Pesanan" },
  { id: "stok", label: "Stok" },
  { id: "ulasan", label: "Ulasan" },
];

const STATUS_LABEL: Record<OrderStatus, string> = {
  diproses: "Diproses",
  dikirim: "Dikirim",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};
const STATUSES: OrderStatus[] = ["diproses", "dikirim", "selesai", "dibatalkan"];

/** Setelah data gudang berubah, semua data selain akun dimuat ulang (stok, beranda, produk, keranjang, riwayat). */
function useRefreshAll() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "me" });
}

export function Gudang() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab: Tab = raw === "stok" || raw === "ulasan" ? raw : "pesanan";
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({ pesanan: null, stok: null, ulasan: null });

  // Ringkasan untuk angka di tab
  const counts = useQuery({ queryKey: ["admin", "orders", ""], queryFn: () => api.get<AdminOrders>("/admin/orders") });
  const products = useQuery({ queryKey: ["admin", "products"], queryFn: () => api.get<{ products: AdminProduct[] }>("/admin/products") });
  const reviews = useQuery({ queryKey: ["admin", "reviews"], queryFn: () => api.get<{ reviews: AdminReview[] }>("/admin/reviews") });

  const badge: Record<Tab, number | undefined> = {
    pesanan: counts.data?.counts.diproses ?? (counts.data ? 0 : undefined),
    stok: products.data?.products.filter((p) => p.stock <= 6).length,
    ulasan: reviews.data?.reviews.filter((r) => r.status === "menunggu").length,
  };
  const badgeTitle: Record<Tab, string> = {
    pesanan: "pesanan perlu diproses",
    stok: "produk menipis atau habis",
    ulasan: "ulasan menunggu",
  };

  const select = (t: Tab, focus = false) => {
    const next = new URLSearchParams();
    if (t !== "pesanan") next.set("tab", t);
    setParams(next, { replace: true });
    if (focus) tabRefs.current[t]?.focus();
  };

  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = TABS.findIndex((t) => t.id === tab);
    let j = -1;
    if (e.key === "ArrowRight") j = (i + 1) % TABS.length;
    else if (e.key === "ArrowLeft") j = (i - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = TABS.length - 1;
    if (j < 0) return;
    e.preventDefault();
    select(TABS[j].id, true);
  };

  return (
    <Layout page="gudang" title="Panel gudang">
      <main className="wrap page gudang">
        <div className="gudang__head">
          <p className="gudang__eyebrow">
            <img src="/icons/dot-green.svg" width={8} height={8} alt="" />
            Gudang Medan
          </p>
          <h1 className="gudang__title">Panel gudang</h1>
          <p className="gudang__lead">Proses pesanan yang masuk, perbarui stok dan harga, lalu tampilkan ulasan lab.</p>
        </div>

        <div className="tabs" role="tablist" aria-label="Bagian panel gudang" onKeyDown={onTabKey}>
          {TABS.map((t) => (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              className={"tab" + (tab === t.id ? " is-active" : "")}
              onClick={() => select(t.id)}
            >
              <span className="tab__label">
                {t.label}
                {badge[t.id] !== undefined && badge[t.id]! > 0 && (
                  <span className="tab__count" title={`${badge[t.id]} ${badgeTitle[t.id]}`}>
                    {badge[t.id]}
                    <span className="sr-only"> {badgeTitle[t.id]}</span>
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>

        <section className="gudang__panel" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === "pesanan" && <OrdersTab />}
          {tab === "stok" && <StockTab query={products} />}
          {tab === "ulasan" && <ReviewsTab query={reviews} />}
        </section>
      </main>
    </Layout>
  );
}

/* ====================================================================== */
/* Pesanan                                                                 */
/* ====================================================================== */

function OrdersTab() {
  const [params, setParams] = useSearchParams();
  const rawStatus = params.get("status") ?? "";
  const status = (STATUSES as string[]).includes(rawStatus) ? (rawStatus as OrderStatus) : "";
  const toast = useToast();
  const refresh = useRefreshAll();
  const [confirmId, setConfirmId] = useState<number | null>(null);

  const orders = useQuery({
    queryKey: ["admin", "orders", status],
    queryFn: () => api.get<AdminOrders>(`/admin/orders${status ? `?status=${status}` : ""}`),
  });
  const counts = orders.data?.counts ?? {};
  const total = STATUSES.reduce((s, k) => s + (counts[k] ?? 0), 0);

  const update = useMutation({
    mutationFn: (v: { order: AdminOrder; status: "dikirim" | "selesai" | "dibatalkan" }) =>
      api.patch(`/admin/orders/${v.order.id}`, { status: v.status }),
    onSuccess: async (_d, v) => {
      setConfirmId(null);
      const msg = {
        dikirim: `${v.order.invoiceNo} ditandai dikirim`,
        selesai: `${v.order.invoiceNo} ditandai diterima`,
        dibatalkan: `${v.order.invoiceNo} dibatalkan, stok dikembalikan`,
      }[v.status];
      toast(msg);
      await refresh();
    },
    onError: (err) => toast(err.message),
  });
  const busyId = update.isPending ? update.variables?.order.id : undefined;

  const setStatus = (s: OrderStatus | "") => {
    const next = new URLSearchParams(params);
    if (s) next.set("status", s);
    else next.delete("status");
    setParams(next, { replace: true });
    setConfirmId(null);
  };

  return (
    <div className="gd-stack">
      <div className="gd-toolbar">
        <div className="gd-filters" role="group" aria-label="Saring status pesanan">
          <FilterChip active={!status} onClick={() => setStatus("")} label="Semua" count={orders.data ? total : undefined} />
          {STATUSES.map((s) => (
            <FilterChip key={s} active={status === s} onClick={() => setStatus(s)} label={STATUS_LABEL[s]} count={orders.data ? counts[s] ?? 0 : undefined} />
          ))}
        </div>
        <p className="gd-toolbar__note">Pesanan sebelum 14.00 WIB dikirim hari ini untuk zona Medan.</p>
      </div>

      {orders.isPending || orders.error ? (
        <LoadState error={orders.error} label="Memuat pesanan" />
      ) : orders.data.orders.length === 0 ? (
        <div className="panel gd-empty">
          <strong>{status ? `Tidak ada pesanan ${STATUS_LABEL[status].toLowerCase()}` : "Belum ada pesanan"}</strong>
          <span>Pesanan baru dari lab akan muncul di sini setelah pembayaran berhasil.</span>
        </div>
      ) : (
        <div className="panel gd-table gd-table--orders">
          <div className="gd-thead" aria-hidden="true">
            <span>Faktur</span>
            <span>Lab</span>
            <span>Kota dan pengiriman</span>
            <span className="r">Total</span>
            <span>Status</span>
            <span className="r">Aksi</span>
          </div>
          <ul className="gd-rows">
            {orders.data.orders.map((o) => (
              <li key={o.id} className="gd-row">
                <div className="gd-cell gd-cell--inv">
                  <span className="mono gd-inv">{o.invoiceNo}</span>
                  <span className="gd-sub">
                    {dateShort(o.createdAt)}, {timeHM(o.createdAt)} WIB
                  </span>
                </div>
                <div className="gd-cell gd-cell--lab">
                  <strong>{o.orgName}</strong>
                  <span className="gd-sub">
                    Penerima {o.recipientName}, {o.itemCount} barang
                  </span>
                </div>
                <div className="gd-cell gd-cell--ship">
                  <span>{o.cityZone}</span>
                  <span className="gd-sub">
                    {o.shippingName}
                    {o.resi && (
                      <>
                        <br />
                        <span className="mono">{o.resi}</span>
                      </>
                    )}
                  </span>
                </div>
                <div className="gd-cell gd-cell--total">
                  <span className="gd-label">Total</span>
                  <strong>{rupiah(o.total)}</strong>
                </div>
                <div className="gd-cell gd-cell--status">
                  <span className={`status status--${o.status}`}>{STATUS_LABEL[o.status]}</span>
                </div>
                <div className="gd-cell gd-cell--act">
                  {confirmId === o.id ? (
                    <div className="gd-confirm" role="group" aria-label={`Konfirmasi batal ${o.invoiceNo}`}>
                      <span>Batalkan pesanan ini? Stok dikembalikan ke gudang.</span>
                      <div className="gd-actions">
                        <button type="button" className="btn btn--sm btn--secondary" onClick={() => setConfirmId(null)} disabled={busyId === o.id}>
                          Tidak
                        </button>
                        <button
                          type="button"
                          className="btn btn--sm btn--danger"
                          disabled={busyId === o.id}
                          aria-busy={busyId === o.id}
                          onClick={() => update.mutate({ order: o, status: "dibatalkan" })}
                        >
                          Ya, batalkan
                        </button>
                      </div>
                    </div>
                  ) : o.status === "diproses" ? (
                    <div className="gd-actions">
                      <button type="button" className="btn btn--sm btn--secondary" onClick={() => setConfirmId(o.id)} disabled={busyId === o.id}>
                        Batalkan
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm btn--primary"
                        disabled={busyId === o.id}
                        aria-busy={busyId === o.id}
                        onClick={() => update.mutate({ order: o, status: "dikirim" })}
                      >
                        <img src="/icons/truck.svg" width={16} height={16} alt="" />
                        Tandai dikirim
                      </button>
                    </div>
                  ) : o.status === "dikirim" ? (
                    <div className="gd-actions">
                      <button
                        type="button"
                        className="btn btn--sm btn--primary"
                        disabled={busyId === o.id}
                        aria-busy={busyId === o.id}
                        onClick={() => update.mutate({ order: o, status: "selesai" })}
                      >
                        Tandai diterima
                      </button>
                    </div>
                  ) : (
                    <span className="gd-sub">
                      {o.status === "selesai" && o.deliveredAt ? `Diterima ${dateShort(o.deliveredAt)}` : "Tidak ada aksi"}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function FilterChip({ active, onClick, label, count }: { active: boolean; onClick: () => void; label: string; count?: number }) {
  return (
    <button type="button" className={"gd-chip" + (active ? " is-active" : "")} aria-pressed={active} onClick={onClick}>
      {label}
      {count !== undefined && <span className="gd-chip__count">{count}</span>}
    </button>
  );
}

/* ====================================================================== */
/* Stok                                                                    */
/* ====================================================================== */

type StockFilter = "semua" | "menipis" | "habis" | "diminta";

function StockTab({ query }: { query: UseQueryResult<{ products: AdminProduct[] }> }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<StockFilter>("semua");
  const all = query.data?.products;

  const groups = useMemo(() => {
    const list = all ?? [];
    return {
      semua: list,
      menipis: list.filter((p) => stockInfo(p).level === "low"),
      habis: list.filter((p) => p.stock <= 0),
      diminta: list.filter((p) => p.alertCount > 0),
    };
  }, [all]);

  const needle = q.trim().toLowerCase();
  const shown = groups[filter].filter(
    (p) => !needle || p.code.toLowerCase().includes(needle) || p.name.toLowerCase().includes(needle) || p.brand.toLowerCase().includes(needle),
  );

  if (query.isPending || query.error) return <LoadState error={query.error} label="Memuat stok" />;

  return (
    <div className="gd-stack">
      <div className="gd-toolbar">
        <div className="gd-filters" role="group" aria-label="Saring produk">
          <FilterChip active={filter === "semua"} onClick={() => setFilter("semua")} label="Semua" count={groups.semua.length} />
          <FilterChip active={filter === "menipis"} onClick={() => setFilter("menipis")} label="Menipis" count={groups.menipis.length} />
          <FilterChip active={filter === "habis"} onClick={() => setFilter("habis")} label="Habis" count={groups.habis.length} />
          <FilterChip active={filter === "diminta"} onClick={() => setFilter("diminta")} label="Diminta lab" count={groups.diminta.length} />
        </div>
        <div className="gd-search">
          <img src="/icons/search.svg" width={16} height={16} alt="" />
          <label className="sr-only" htmlFor="cari-stok">
            Cari produk di gudang
          </label>
          <input id="cari-stok" type="search" placeholder="Cari kode, nama, atau merek" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="panel gd-empty">
          <strong>Tidak ada produk yang cocok</strong>
          <span>Coba kata kunci lain atau pilih saringan Semua.</span>
        </div>
      ) : (
        <div className="panel gd-table gd-table--stock">
          <div className="gd-thead" aria-hidden="true">
            <span>Kode</span>
            <span>Produk</span>
            <span>Stok</span>
            <span>Harga</span>
            <span>Permintaan</span>
            <span className="r">Aksi</span>
          </div>
          <ul className="gd-rows">
            {shown.map((p) => (
              <StockRow key={`${p.id}-${p.stock}-${p.price}-${p.restockDate ?? ""}`} product={p} />
            ))}
          </ul>
          <p className="gd-foot">Stok yang diubah langsung terlihat di katalog. Isi tanggal masuk lagi bila stok habis.</p>
        </div>
      )}
    </div>
  );
}

function StockRow({ product: p }: { product: AdminProduct }) {
  const toast = useToast();
  const refresh = useRefreshAll();
  const [stock, setStock] = useState(String(p.stock));
  const [price, setPrice] = useState(String(p.price));
  const [restock, setRestock] = useState(p.restockDate ?? "");
  const [error, setError] = useState<string | null>(null);

  const stockNum = stock === "" ? NaN : Number(stock);
  const priceNum = price === "" ? NaN : Number(price);
  const changes: { stock?: number; price?: number; restockDate?: string | null } = {};
  if (stockNum !== p.stock) changes.stock = stockNum;
  if (priceNum !== p.price) changes.price = priceNum;
  if (stockNum === 0 && (restock || null) !== p.restockDate) changes.restockDate = restock || null;
  const dirty = Object.keys(changes).length > 0;

  const save = useMutation({
    mutationFn: () => api.patch(`/admin/products/${p.id}`, changes),
    onSuccess: async () => {
      toast(`${p.shortName} disimpan`);
      await refresh();
    },
    onError: (err) => setError(err.message),
  });

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!dirty || save.isPending) return;
    setError(null);
    save.mutate();
  };

  const reset = () => {
    setStock(String(p.stock));
    setPrice(String(p.price));
    setRestock(p.restockDate ?? "");
    setError(null);
  };

  const id = `p${p.id}`;
  return (
    <li className={"gd-row" + (dirty ? " is-dirty" : "")}>
      <form className="gd-row__form" onSubmit={onSubmit} aria-label={`Ubah ${p.shortName}`}>
        <div className="gd-cell gd-cell--code">
          <span className="mono">{p.code}</span>
        </div>
        <div className="gd-cell gd-cell--product">
          <strong>{p.name}</strong>
          <span className="gd-sub">
            {p.category.name}, {p.brand}
          </span>
        </div>
        <div className="gd-cell gd-cell--stock">
          <div className="gd-inline">
            <label className="sr-only" htmlFor={`${id}-stok`}>
              Stok {p.shortName}
            </label>
            <span className="gd-input gd-input--num">
              <input
                id={`${id}-stok`}
                type="number"
                inputMode="numeric"
                min={0}
                max={100000}
                step={1}
                required
                value={stock}
                onChange={(e) => setStock(e.target.value)}
              />
            </span>
            <span className="gd-unit">{p.unit}</span>
          </div>
          <StockStatus stock={Number.isFinite(stockNum) ? stockNum : 0} restockDate={stockNum === 0 ? restock || null : null} />
          {stockNum === 0 && (
            <label className="gd-restock">
              <span>Masuk lagi</span>
              <span className="gd-input">
                <input type="date" value={restock} onChange={(e) => setRestock(e.target.value)} />
              </span>
            </label>
          )}
        </div>
        <div className="gd-cell gd-cell--price">
          <label className="sr-only" htmlFor={`${id}-harga`}>
            Harga {p.shortName}
          </label>
          <span className="gd-input gd-input--price">
            <span aria-hidden="true">Rp</span>
            <input
              id={`${id}-harga`}
              type="number"
              inputMode="numeric"
              min={0}
              step={500}
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </span>
          {p.subscriberPrice != null && <span className="gd-sub">Langganan {rupiah(p.subscriberPrice)}</span>}
        </div>
        <div className="gd-cell gd-cell--alert">
          {p.alertCount > 0 ? (
            <span className="gd-alert">
              <img src="/icons/chat.svg" width={14} height={14} alt="" />
              {p.alertCount} lab minta dikabari
            </span>
          ) : (
            <span className="gd-sub">Belum ada</span>
          )}
        </div>
        <div className="gd-cell gd-cell--act">
          {error && (
            <span className="gd-error" role="alert">
              {error}
            </span>
          )}
          <div className="gd-actions">
            {dirty && (
              <button type="button" className="gd-reset" onClick={reset} disabled={save.isPending}>
                Batal
              </button>
            )}
            <button type="submit" className={"btn btn--sm " + (dirty ? "btn--primary" : "btn--secondary")} disabled={!dirty || save.isPending} aria-busy={save.isPending}>
              {save.isPending ? "Menyimpan" : "Simpan"}
            </button>
          </div>
        </div>
      </form>
    </li>
  );
}

/* ====================================================================== */
/* Ulasan                                                                  */
/* ====================================================================== */

function ReviewsTab({ query }: { query: UseQueryResult<{ reviews: AdminReview[] }> }) {
  const toast = useToast();
  const refresh = useRefreshAll();
  const set = useMutation({
    mutationFn: (v: { review: AdminReview; status: "tampil" | "menunggu" }) => api.patch(`/admin/reviews/${v.review.id}`, { status: v.status }),
    onSuccess: async (_d, v) => {
      toast(v.status === "tampil" ? `Ulasan ${v.review.author} ditampilkan` : `Ulasan ${v.review.author} disembunyikan`);
      await refresh();
    },
    onError: (err) => toast(err.message),
  });
  const busyId = set.isPending ? set.variables?.review.id : undefined;

  if (query.isPending || query.error) return <LoadState error={query.error} label="Memuat ulasan" />;
  const list = query.data.reviews;
  const pending = list.filter((r) => r.status === "menunggu").length;

  if (list.length === 0) {
    return (
      <div className="panel gd-empty">
        <strong>Belum ada ulasan</strong>
        <span>Ulasan dari lab muncul di sini setelah pesanan diterima.</span>
      </div>
    );
  }

  return (
    <div className="gd-stack">
      <p className="gd-toolbar__note">
        {pending > 0 ? `${pending} ulasan menunggu ditampilkan. ` : "Semua ulasan sudah ditinjau. "}
        Ulasan yang ditampilkan muncul di halaman produk.
      </p>
      <ul className="gd-reviews">
        {list.map((r) => (
          <li key={r.id} className={"panel gd-review" + (r.status === "menunggu" ? " is-pending" : "")}>
            <div className="gd-review__head">
              <div className="gd-review__who">
                <span className="gd-review__product">
                  <span className="mono">{r.productCode}</span>
                  <strong>{r.productName}</strong>
                </span>
                <span className="gd-sub">
                  {r.author}, {dateShort(r.createdAt)}
                </span>
              </div>
              <span className={"status " + (r.status === "tampil" ? "status--selesai" : "status--diproses")}>
                {r.status === "tampil" ? "Tampil" : "Menunggu"}
              </span>
            </div>
            <div className="gd-review__body">
              <span className="gd-stars" role="img" aria-label={`${r.rating} dari 5 bintang`}>
                {[1, 2, 3, 4, 5].map((i) => (
                  <img key={i} src="/icons/star.svg" width={15} height={15} alt="" className={i <= r.rating ? undefined : "is-off"} />
                ))}
              </span>
              <p>{r.body}</p>
              {r.photos.length > 0 && (
                <div className="gd-photos">
                  {r.photos.map((src, i) => (
                    <a key={src} href={src} target="_blank" rel="noreferrer" className="foto">
                      <img src={src} alt={`Foto ${i + 1} dari ulasan ${r.author}`} loading="lazy" />
                    </a>
                  ))}
                </div>
              )}
            </div>
            <div className="gd-review__foot">
              {r.status === "menunggu" ? (
                <button
                  type="button"
                  className="btn btn--sm btn--primary"
                  disabled={busyId === r.id}
                  aria-busy={busyId === r.id}
                  onClick={() => set.mutate({ review: r, status: "tampil" })}
                >
                  Tampilkan
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn--sm btn--secondary"
                  disabled={busyId === r.id}
                  aria-busy={busyId === r.id}
                  onClick={() => set.mutate({ review: r, status: "menunggu" })}
                >
                  Sembunyikan
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
