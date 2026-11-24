import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";
import { Layout } from "../components/Layout";
import { ProductCard } from "../components/ProductCard";
import { useToast } from "../components/Toast";
import { Icon, LoadState, Meter, ProductPhoto } from "../components/ui";
import { api, type Category, type Product } from "../lib/api";
import { dayMonth, intervalLabel, stockInfo, timeHM } from "../lib/format";
import { useAddToCart, useMe } from "../lib/hooks";

interface HomeData {
  stockboard: Product[];
  popular: Product[];
  categories: Category[];
  reorder: { product: Product; lastOrderedAt: string; lastQty: number; intervalDays: number | null }[];
  updatedAt: string;
}

export function Beranda() {
  const me = useMe();
  const home = useQuery({ queryKey: ["home", me.data?.id ?? 0], queryFn: () => api.get<HomeData>("/home") });
  const d = home.data;

  return (
    <Layout page="beranda">
      <main className="wrap page home">
        <section className="hero">
          <div className="hero__copy">
            <h1 className="hero__title">Stok bahan lab, terlihat sebelum Anda memesan.</h1>
            <p className="hero__lead">
              Katalog khusus laboratorium dan klinik gigi. Cek ketersediaan di gudang Medan, pesan dari ponsel, dan terima di hari yang sama.
            </p>
            <div className="hero__actions">
              <Link className="btn btn--primary btn--lg" to="/katalog">
                Lihat katalog
                <Icon name="arrow-white" />
              </Link>
              <Link className="link-underline" to="/bantuan#cara-pemesanan">
                Cara memesan
              </Link>
            </div>
          </div>

          <div className="panel stockboard" aria-labelledby="stok-title">
            <div className="stockboard__head">
              <img src="/icons/dot-green.svg" width={8} height={8} alt="" />
              <h2 id="stok-title">Stok gudang Medan</h2>
              <span>{d ? `Diperbarui ${timeHM(d.updatedAt)} WIB` : "Memuat"}</span>
            </div>
            {d?.stockboard.map((p) => {
              const info = stockInfo(p);
              return (
                <Link key={p.id} to={`/produk/${encodeURIComponent(p.code)}`} className="stockboard__row">
                  <span className="code">{p.code}</span>
                  <span className="name">{p.shortName}</span>
                  <Meter stock={p.stock} restockDate={p.restockDate} />
                  <span className={"qty" + (info.level === "low" ? " qty--low" : info.level === "out" ? " qty--out" : "")}>{p.stock}</span>
                </Link>
              );
            })}
            <div className="stockboard__foot">
              <p>Jumlah diambil dari gudang, bukan perkiraan.</p>
              <Link className="link-arrow" to="/katalog?sort=stok">
                Semua stok
                <Icon name="arrow-green" />
              </Link>
            </div>
          </div>
        </section>

        {home.error && <LoadState error={home.error} />}

        {me.data && d && d.reorder.length > 0 && <ReorderSection items={d.reorder} orgName={me.data.orgName} />}

        <section className="section" aria-labelledby="kategori">
          <div className="section__head">
            <div className="section__titles">
              <h2 className="section__title" id="kategori">
                Kategori bahan
              </h2>
            </div>
            <Link className="link-arrow" to="/katalog">
              Semua kategori
              <Icon name="arrow-green" />
            </Link>
          </div>
          <nav className="panel cats" aria-label="Kategori bahan">
            {(d?.categories ?? []).slice(0, 6).map((c) => (
              <Link key={c.slug} to={`/katalog/${c.slug}`}>
                <ProductPhoto photo={{ src: c.photo, ...CATEGORY_CROP[c.slug] }} />
                <div className="cats__text">
                  <strong>{c.name}</strong>
                  <span>{c.productCount} produk</span>
                </div>
              </Link>
            ))}
          </nav>
        </section>

        <section className="section" aria-labelledby="populer">
          <div className="section__head">
            <div className="section__titles">
              <h2 className="section__title" id="populer">
                Paling sering dipesan lab
              </h2>
              <p className="section__sub">Dihitung dari pesanan lab di Medan selama 30 hari terakhir.</p>
            </div>
            <Link className="link-arrow" to="/katalog">
              Lihat katalog
              <Icon name="arrow-green" />
            </Link>
          </div>
          <div className="product-grid">
            {d?.popular.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </section>
      </main>
    </Layout>
  );
}

/** Crop foto kategori, mengikuti mockup. */
const CATEGORY_CROP: Record<string, { zoom: number; x: number; y: number }> = {
  gips: { zoom: 1.9, x: 0.72, y: 0.73 },
  wax: { zoom: 1.55, x: 0.63, y: 0.37 },
  bur: { zoom: 1.1, x: 0.55, y: 0.45 },
  pmma: { zoom: 1, x: 0.5, y: 0.5 },
  cetak: { zoom: 1, x: 0.5, y: 0.5 },
  sarung: { zoom: 1, x: 0.5, y: 0.5 },
  poles: { zoom: 1, x: 0.5, y: 0.5 },
};

function ReorderSection({ items, orgName }: { items: HomeData["reorder"]; orgName: string }) {
  const add = useAddToCart();
  const navigate = useNavigate();
  const toast = useToast();
  const reorder = async (r: HomeData["reorder"][number]) => {
    if (r.product.stock <= 0) {
      toast(`${r.product.shortName} sedang habis`);
      return;
    }
    await add.mutateAsync({ productId: r.product.id, qty: r.lastQty, name: r.product.shortName });
    navigate("/keranjang");
  };
  return (
    <section className="section" aria-labelledby="pesan-ulang">
      <div className="section__head">
        <div className="section__titles">
          <h2 className="section__title" id="pesan-ulang">
            Pesan ulang dari riwayat Anda
          </h2>
          <p className="section__sub">Disusun dari pesanan {orgName} beberapa bulan terakhir.</p>
        </div>
        <Link className="link-arrow" to="/riwayat">
          Lihat semua riwayat
          <Icon name="arrow-green" />
        </Link>
      </div>
      <div className="panel reorder">
        {items.map((r) => (
          <div className="reorder__item" key={r.product.id}>
            <ProductPhoto photo={r.product.photo} alt={r.product.shortName} />
            <div className="reorder__text">
              <strong>
                <Link to={`/produk/${encodeURIComponent(r.product.code)}`}>{r.product.shortName}</Link>
              </strong>
              <span>
                Terakhir {dayMonth(r.lastOrderedAt)}, {r.lastQty} {r.product.unit}
              </span>
              <small>{intervalLabel(r.intervalDays)}</small>
            </div>
            <button className="btn btn--primary btn--sm" type="button" onClick={() => reorder(r)} disabled={add.isPending}>
              Pesan ulang
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
