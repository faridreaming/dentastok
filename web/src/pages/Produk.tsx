import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Layout } from "../components/Layout";
import { Icon, LoadState, Meter } from "../components/ui";
import { api, ApiError, type Photo, type ProductDetail, type PublicReview, type ShippingMethod } from "../lib/api";
import { dateOnlyShort, dateShort, rupiah, stockInfo } from "../lib/format";
import { useAddToCart, useMe, useStockAlert } from "../lib/hooks";

interface ProductResponse {
  product: ProductDetail;
  rating: { average: number | null; count: number };
  reviews: PublicReview[];
  alertRequested: boolean;
}

export function Produk() {
  const { code = "" } = useParams();
  const product = useQuery({
    queryKey: ["product", code],
    queryFn: () => api.get<ProductResponse>(`/products/${encodeURIComponent(code)}`),
    retry: (n, err) => !(err instanceof ApiError && err.status === 404) && n < 2,
  });

  if (product.error instanceof ApiError && product.error.status === 404) {
    return (
      <Layout page="produk" title="Produk tidak ditemukan">
        <main className="wrap page produk">
          <Crumbs />
          <div className="info" style={{ minHeight: "40vh" }}>
            <h1 className="info__title">Produk tidak ditemukan</h1>
            <p style={{ fontSize: 16, color: "var(--ink-2)" }}>
              Kode produk <span className="mono">{code}</span> tidak ada di katalog. Mungkin produknya sudah tidak dijual atau alamatnya salah ketik.
            </p>
            <div>
              <Link className="btn btn--secondary" to="/katalog">
                Lihat katalog
                <Icon name="arrow-ink" />
              </Link>
            </div>
          </div>
        </main>
      </Layout>
    );
  }

  if (!product.data) {
    return (
      <Layout page="produk" title="Produk">
        <main className="wrap page produk">
          <Crumbs />
          <LoadState error={product.error} label="Memuat produk" />
        </main>
      </Layout>
    );
  }

  return <ProdukDetail key={code} data={product.data} />;
}

function Crumbs({ category, name }: { category?: { slug: string; name: string }; name?: string }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <ol>
        <li>
          <Link to="/">Beranda</Link>
        </li>
        <li>
          <Icon name="chev-right" size={14} />
          <Link to="/katalog">Katalog</Link>
        </li>
        {category && (
          <li>
            <Icon name="chev-right" size={14} />
            <Link to={`/katalog/${category.slug}`}>{category.name}</Link>
          </li>
        )}
        {name && (
          <li>
            <Icon name="chev-right" size={14} />
            <span aria-current="page">{name}</span>
          </li>
        )}
      </ol>
    </nav>
  );
}

function ProdukDetail({ data }: { data: ProductResponse }) {
  const { product: p, rating, reviews, alertRequested } = data;
  const me = useMe();
  const add = useAddToCart();
  const alert = useStockAlert();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const shipping = useQuery({
    queryKey: ["shipping-methods"],
    queryFn: () => api.get<{ methods: ShippingMethod[] }>("/shipping-methods").then((d) => d.methods),
    staleTime: 5 * 60_000,
  });

  const inStock = p.stock > 0;
  const info = stockInfo(p);
  const [raw, setRaw] = useState("1");
  const [buying, setBuying] = useState(false);
  const max = Math.max(1, p.stock);
  const clamp = (v: number) => Math.min(max, Math.max(1, Number.isFinite(v) ? Math.trunc(v) : 1));
  const qty = clamp(parseInt(raw, 10));

  const [tab, setTab] = useState<TabId>(location.hash === "#ulasan" ? "ulasan" : "deskripsi");

  const addToCart = () => add.mutate({ productId: p.id, qty, name: p.shortName });
  const buyNow = async () => {
    setBuying(true);
    try {
      await add.mutateAsync({ productId: p.id, qty, name: p.shortName });
      navigate("/checkout");
    } catch {
      // Pesan galat sudah ditampilkan sebagai toast oleh useAddToCart
    } finally {
      setBuying(false);
    }
  };
  const requestAlert = () =>
    alert.mutate({ code: p.code, name: p.shortName }, { onSuccess: () => qc.invalidateQueries({ queryKey: ["product", p.code] }) });

  const avg = rating.average === null ? null : rating.average.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const zone = me.data?.cityZone.split(",")[0].trim();

  return (
    <Layout page="produk" title={p.isActive ? p.name : `${p.name} (tidak dijual)`} active={p.category.slug}>
      <main className="wrap page produk">
        <Crumbs category={p.category} name={p.name} />

        <div className="detail">
          <Gallery photo={p.photo} name={p.name} />

          <div className="info">
            <div className="info__meta">
              <span className="mono">{p.code}</span>
              <span className="dot" />
              <span>{p.brand}</span>
            </div>
            <h1 className="info__title">{p.name}</h1>
            <div className="info__rating">
              {avg ? (
                <>
                  <span className="info__star">
                    <img src="/icons/star.svg" width={14.27} height={13.57} alt="" />
                  </span>
                  <strong>{avg}</strong>
                  <span>dari {rating.count} ulasan lab</span>
                </>
              ) : (
                <span>Belum ada ulasan lab</span>
              )}
            </div>

            {p.isActive ? (
              <>
                <div className="info__price">
                  <div className="info__price-main">
                    <strong>{rupiah(p.price)}</strong>
                    <span>/ {p.unit}</span>
                  </div>
                  {p.subscriberPrice !== null && (
                    <div className="info__price-sub">
                      <span className="badge">Harga langganan</span>
                      <span>
                        {rupiah(p.subscriberPrice)}{" "}
                        {me.data?.isSubscriber ? "berlaku untuk lab Anda, potongan dihitung di keranjang" : "untuk lab yang memesan rutin"}
                      </span>
                    </div>
                  )}
                </div>

                <div className="info__stock">
                  <div className={"info__stock-row" + (info.level === "low" ? " stock--low" : info.level === "out" ? " stock--out" : "")}>
                    <Meter stock={p.stock} restockDate={p.restockDate} />
                    <strong>
                      {info.level === "ok"
                        ? `${p.stock} ${p.unit} tersedia di gudang Medan`
                        : info.level === "low"
                          ? `Sisa ${p.stock} ${p.unit} di gudang Medan`
                          : p.restockDate
                            ? `Stok habis, masuk lagi ${dateOnlyShort(p.restockDate)}`
                            : "Stok habis"}
                    </strong>
                  </div>
                  <div className="info__stock-row info__stock-row--time">
                    {inStock ? (
                      <>
                        <Icon name="clock" />
                        <Cutoff />
                      </>
                    ) : (
                      <>
                        <Icon name="info-sm" />
                        <span>
                          {p.preorder ? "Bisa pre-order lewat WhatsApp. " : ""}
                          Aktifkan pengingat, kami kabari lewat WhatsApp saat stok masuk.
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="qty">
                  <label className="qty__label" htmlFor="jumlah">
                    Jumlah
                  </label>
                  <div className="stepper">
                    <button
                      className="stepper__btn"
                      type="button"
                      aria-label="Kurangi jumlah"
                      disabled={!inStock || qty <= 1}
                      onClick={() => setRaw(String(clamp(qty - 1)))}
                    >
                      <Icon name="minus" />
                    </button>
                    <input
                      className="stepper__input mono"
                      id="jumlah"
                      name="jumlah"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={max}
                      value={inStock ? raw : "0"}
                      disabled={!inStock}
                      onChange={(e) => setRaw(e.target.value)}
                      onBlur={() => setRaw(String(qty))}
                    />
                    <button
                      className="stepper__btn"
                      type="button"
                      aria-label="Tambah jumlah"
                      disabled={!inStock || qty >= max}
                      onClick={() => setRaw(String(clamp(qty + 1)))}
                    >
                      <Icon name="plus" />
                    </button>
                  </div>
                  <span className="qty__unit">{p.unit}</span>
                  <span className="qty__spacer" />
                  {inStock && (
                    <span className="qty__total">
                      <span>Subtotal</span>
                      <output htmlFor="jumlah" aria-live="polite">
                        {rupiah(qty * p.price)}
                      </output>
                    </span>
                  )}
                </div>

                <div className="info__actions">
                  {inStock ? (
                    <>
                      <button
                        className="btn btn--primary info__add"
                        type="button"
                        onClick={addToCart}
                        disabled={add.isPending}
                        aria-busy={add.isPending && !buying}
                      >
                        <Icon name="plus-white" />
                        Tambah ke keranjang
                      </button>
                      <button className="btn btn--secondary info__buy" type="button" onClick={buyNow} disabled={add.isPending} aria-busy={buying}>
                        Beli sekarang
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        className="btn btn--primary info__add"
                        type="button"
                        onClick={requestAlert}
                        disabled={alertRequested || alert.isPending}
                        aria-busy={alert.isPending}
                      >
                        {alertRequested ? (
                          <>
                            <Icon name="check-white" />
                            Pengingat stok sudah aktif
                          </>
                        ) : (
                          "Kabari saat tersedia"
                        )}
                      </button>
                      <Link className="btn btn--secondary info__buy" to={`/katalog/${p.category.slug}`}>
                        Lihat produk lain
                      </Link>
                    </>
                  )}
                </div>

                <section className="panel ship" aria-labelledby="kirim-title">
                  <div className="ship__head">
                    <Icon name="truck-ink" size={18} />
                    <h2 id="kirim-title">{zone ? `Pengiriman ke ${zone}` : "Pengiriman dari gudang Medan"}</h2>
                    {me.data ? (
                      <Link to="/checkout">Ubah</Link>
                    ) : (
                      <Link to={`/masuk?next=${encodeURIComponent(location.pathname)}`}>Masuk</Link>
                    )}
                  </div>
                  {shipping.data ? (
                    <ul className="ship__list">
                      {shipping.data.map((m) => (
                        <li key={m.code}>
                          <span className="ship__name">
                            <strong>{m.name}</strong>
                            <span>{m.eta}</span>
                          </span>
                          <span className="ship__cost">{rupiah(Number(m.cost))}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <ul className="ship__list">
                      <li>
                        <span className="ship__name">
                          <span role={shipping.error ? "alert" : undefined}>{shipping.error ? shipping.error.message : "Memuat ongkir..."}</span>
                        </span>
                      </li>
                    </ul>
                  )}
                </section>
              </>
            ) : (
              <div className="info__archived" role="status">
                <span className="info__archived-icon">
                  <Icon name="info" size={20} />
                </span>
                <div className="info__archived-text">
                  <strong>Produk ini sudah tidak dijual</strong>
                  <p>
                    DentaStok tidak lagi menyediakan {p.shortName}, jadi produk ini tidak bisa dimasukkan ke keranjang. Halaman ini tetap ada
                    supaya spesifikasi dan ulasan lab masih bisa dibaca.
                  </p>
                  <div className="info__archived-actions">
                    <Link className="btn btn--primary" to={`/katalog/${p.category.slug}`}>
                      Lihat {p.category.name} lainnya
                      <Icon name="arrow-white" />
                    </Link>
                    {me.data && (
                      <Link className="btn btn--secondary" to="/riwayat">
                        Riwayat pesanan
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <Tabs tab={tab} setTab={setTab} product={p} rating={rating} avg={avg} reviews={reviews} loggedIn={!!me.data} />
      </main>
    </Layout>
  );
}

/* ---------- Galeri ---------- */

/**
 * Crop seperti versi statis: foto ditutupkan ke kotak (cover), diperbesar `zoom` kali,
 * lalu digeser supaya titik fokus (x, y) berada di tengah kotak tanpa keluar dari tepi foto.
 * Butuh rasio asli foto, jadi dihitung setelah foto dimuat.
 */
function focusStyle(photo: Photo, imgRatio: number, boxRatio: number): CSSProperties {
  const coverW = imgRatio >= boxRatio ? imgRatio / boxRatio : 1;
  const coverH = imgRatio >= boxRatio ? 1 : boxRatio / imgRatio;
  const w = coverW * photo.zoom * 100;
  const h = coverH * photo.zoom * 100;
  const clamp = (v: number, size: number) => Math.min(0, Math.max(100 - size, v));
  return { left: `${clamp(50 - photo.x * w, w)}%`, top: `${clamp(50 - photo.y * h, h)}%`, width: `${w}%`, height: `${h}%` };
}

function FocusImg({ photo, boxRatio, alt = "", className }: { photo: Photo; boxRatio: number; alt?: string; className?: string }) {
  const [ratio, setRatio] = useState<number | null>(null);
  const read = (img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth) setRatio(img.naturalWidth / img.naturalHeight);
  };
  const style: CSSProperties = ratio
    ? focusStyle(photo, ratio, boxRatio)
    : { inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: `${photo.x * 100}% ${photo.y * 100}%` };
  return <img ref={read} className={className} src={photo.src} alt={alt} style={style} onLoad={(e) => read(e.currentTarget)} />;
}

function Gallery({ photo, name }: { photo: Photo; name: string }) {
  // Foto produk dengan beberapa crop (dekat, sangat dekat, utuh), lalu lembar spesifikasi (ilustrasi)
  const crops: Photo[] = [
    photo,
    { src: photo.src, zoom: photo.zoom * 1.75, x: photo.x, y: Math.min(1, photo.y + 0.02) },
    { src: photo.src, zoom: 1, x: 0.5, y: 0.5 },
  ];
  const [active, setActive] = useState(0);
  const isDoc = active === crops.length;

  return (
    <section className="gallery" aria-label="Foto produk">
      <div className={"foto gallery__main" + (isDoc ? " is-doc" : "")}>
        {isDoc ? (
          <img className="gallery__doc" src="/icons/ilustrasi-doc.svg" width={78} height={78} alt="Ilustrasi lembar spesifikasi produk" />
        ) : (
          <FocusImg className="gallery__photo" photo={crops[active]} boxRatio={600 / 580} alt={name} />
        )}
      </div>
      <div className="gallery__thumbs">
        {crops.map((c, i) => (
          <button
            key={i}
            className={"foto gallery__thumb" + (active === i ? " is-active" : "")}
            type="button"
            aria-pressed={active === i}
            aria-label={`Lihat foto ${i + 1}`}
            onClick={() => setActive(i)}
          >
            <FocusImg photo={c} boxRatio={1} />
          </button>
        ))}
        <button
          className={"foto gallery__thumb gallery__thumb--doc" + (isDoc ? " is-active" : "")}
          type="button"
          aria-pressed={isDoc}
          aria-label="Lihat lembar spesifikasi"
          onClick={() => setActive(crops.length)}
        >
          <img src="/icons/ilustrasi-doc.svg" width={78} height={78} alt="" />
        </button>
      </div>
    </section>
  );
}

/* ---------- Batas kirim hari ini (14.00 WIB) ---------- */

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

function Cutoff() {
  const now = useNow(15_000);
  // WIB = UTC+7 sepanjang tahun (tanpa jam musim panas)
  const wib = new Date(now + 7 * 3600_000);
  const minutesNow = wib.getUTCHours() * 60 + wib.getUTCMinutes() + wib.getUTCSeconds() / 60;
  const left = Math.ceil(14 * 60 - minutesNow);
  if (left <= 0) return <span>Pesan sekarang, dikirim besok pagi (batas kirim hari ini 14.00 WIB sudah lewat)</span>;
  const h = Math.floor(left / 60);
  const m = left % 60;
  const parts = [h > 0 ? `${h} jam` : "", m > 0 ? `${m} menit` : ""].filter(Boolean).join(" ");
  return <span>Pesan dalam {parts} agar dikirim hari ini</span>;
}

/* ---------- Tab informasi ---------- */

type TabId = "deskripsi" | "spesifikasi" | "ulasan";
const TABS: TabId[] = ["deskripsi", "spesifikasi", "ulasan"];

function Tabs({
  tab,
  setTab,
  product: p,
  rating,
  avg,
  reviews,
  loggedIn,
}: {
  tab: TabId;
  setTab: (t: TabId) => void;
  product: ProductDetail;
  rating: ProductResponse["rating"];
  avg: string | null;
  reviews: PublicReview[];
  loggedIn: boolean;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    let next: TabId | null = null;
    if (e.key === "ArrowRight") next = TABS[(i + 1) % TABS.length];
    else if (e.key === "ArrowLeft") next = TABS[(i - 1 + TABS.length) % TABS.length];
    else if (e.key === "Home") next = TABS[0];
    else if (e.key === "End") next = TABS[TABS.length - 1];
    if (next) {
      e.preventDefault();
      setTab(next);
      refs.current[next]?.focus();
    }
  };
  const tabProps = (id: TabId, i: number) => ({
    ref: (el: HTMLButtonElement | null) => {
      refs.current[id] = el;
    },
    className: "tabs__tab",
    type: "button" as const,
    role: "tab",
    id: `tab-${id}`,
    "aria-selected": tab === id,
    "aria-controls": `panel-${id}`,
    tabIndex: tab === id ? 0 : -1,
    onClick: () => setTab(id),
    onKeyDown: (e: KeyboardEvent<HTMLButtonElement>) => onKey(e, i),
  });

  const fullSpecs: [string, string][] = [
    ["Merek", p.brand],
    ...(p.typeLabel ? [["Tipe", p.typeLabel] as [string, string]] : []),
    ["Kemasan", p.unit.charAt(0).toUpperCase() + p.unit.slice(1)],
    ...p.specs,
  ];

  return (
    <section className="tabs" aria-label="Informasi produk">
      <div className="tabs__list" role="tablist" aria-label="Informasi produk">
        <button {...tabProps("deskripsi", 0)}>Deskripsi</button>
        <button {...tabProps("spesifikasi", 1)}>Spesifikasi</button>
        <button {...tabProps("ulasan", 2)}>
          Ulasan lab<span className="tabs__count">{rating.count}</span>
        </button>
      </div>

      <div className="tabs__panel desc" role="tabpanel" id="panel-deskripsi" aria-labelledby="tab-deskripsi" hidden={tab !== "deskripsi"}>
        <div className="desc__text">
          <h2>{p.headline}</h2>
          <p>{p.description}</p>
          {p.uses.length > 0 && (
            <div className="desc__uses">
              <h3>Cocok untuk</h3>
              <ul className="chips">
                {p.uses.map((u) => (
                  <li key={u}>{u}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
        {p.specs.length > 0 && (
          <div className="spec spec--short">
            <h3 className="spec__title">Spesifikasi singkat</h3>
            <dl>
              {p.specs.map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>

      <div className="tabs__panel" role="tabpanel" id="panel-spesifikasi" aria-labelledby="tab-spesifikasi" hidden={tab !== "spesifikasi"}>
        <div className="spec spec--full">
          <h2 className="spec__title">Spesifikasi lengkap</h2>
          <dl>
            <div>
              <dt>Kode produk</dt>
              <dd className="mono">{p.code}</dd>
            </div>
            {fullSpecs.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="tabs__panel reviews" role="tabpanel" id="panel-ulasan" aria-labelledby="tab-ulasan" hidden={tab !== "ulasan"}>
        <div className="reviews__summary">
          <div className="reviews__score">
            {avg ? (
              <>
                <img src="/icons/star.svg" width={14.27} height={13.57} alt="" />
                <strong>{avg}</strong>
                <span>dari {rating.count} ulasan lab</span>
              </>
            ) : (
              <span>Belum ada ulasan untuk produk ini</span>
            )}
          </div>
          <Link className="btn btn--secondary" to={loggedIn ? "/riwayat" : `/masuk?next=${encodeURIComponent("/riwayat")}`}>
            Tulis ulasan
          </Link>
        </div>
        {reviews.length > 0 ? (
          <ul className="reviews__list">
            {reviews.map((r) => (
              <ReviewItem key={r.id} review={r} />
            ))}
          </ul>
        ) : (
          <p className="reviews__empty">Jadilah lab pertama yang mengulas produk ini. Ulasan bisa ditulis dari riwayat pesanan setelah barang diterima.</p>
        )}
      </div>
    </section>
  );
}

function ReviewItem({ review: r }: { review: PublicReview }) {
  return (
    <li>
      <div className="reviews__who">
        <strong>{r.author}</strong>
        <span>{r.city}</span>
      </div>
      <div className="reviews__meta">
        <span className="reviews__stars" role="img" aria-label={`Nilai ${r.rating} dari 5`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <img key={n} src="/icons/star.svg" width={12} height={12} alt="" className={n <= r.rating ? undefined : "is-off"} />
          ))}
        </span>
        <span>{dateShort(r.createdAt)}</span>
      </div>
      <p>{r.body}</p>
      {r.tags.length > 0 && (
        <ul className="reviews__tags">
          {r.tags.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      {r.photos.length > 0 && (
        <div className="reviews__photos">
          {r.photos.map((src, i) => (
            <a key={src + i} className="foto" href={src} target="_blank" rel="noreferrer" aria-label={`Foto ${i + 1} dari ${r.author}, buka di tab baru`}>
              <img src={src} alt="" loading="lazy" />
            </a>
          ))}
        </div>
      )}
    </li>
  );
}
