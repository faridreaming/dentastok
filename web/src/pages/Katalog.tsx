import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { Layout } from "../components/Layout";
import { ProductCard } from "../components/ProductCard";
import { Icon, LoadState } from "../components/ui";
import { api, ApiError, type Category, type Product } from "../lib/api";
import { Stagger } from "../components/Motion";

interface Facet { value: string; count: number }

interface ProductList {
  category: { slug: string; name: string; description: string } | null;
  items: Product[];
  total: number;
  page: number;
  pages: number;
  pageSize: number;
  facets: { categories: Category[]; types: Facet[]; brands: Facet[]; availability: Facet[] };
}

const SORTS: [string, string][] = [
  ["populer", "Paling sering dipesan"],
  ["harga-naik", "Harga terendah"],
  ["harga-turun", "Harga tertinggi"],
  ["stok", "Stok terbanyak"],
];

const AVAIL_LABEL: Record<string, string> = { stok: "Stok tersedia", preorder: "Bisa pre-order" };

/** Parameter URL yang menjadi filter (bisa lebih dari satu nilai). */
const MULTI = ["type", "brand", "avail"] as const;
type MultiKey = (typeof MULTI)[number];

export function Katalog() {
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const q = params.get("q")?.trim() ?? "";
  const sort = SORTS.some(([v]) => v === params.get("sort")) ? params.get("sort")! : "populer";
  const page = Math.max(1, Number(params.get("page")) || 1);
  // Tampilan langsung berubah saat diklik, sebelum navigasi URL selesai (navigasi berjalan sebagai transition)
  const urlKey = (slug ?? "") + "?" + params.toString();
  const [pending, setPending] = useState<{ key: string; sel: Record<string, string[]>; sort?: string; cat?: string | null } | null>(null);
  const live = pending?.key === urlKey ? pending : null;
  useEffect(() => setPending(null), [urlKey]);
  const selected = (k: MultiKey) => live?.sel[k] ?? params.getAll(k);
  const shownSort = live?.sort ?? sort;
  const shownCat = live && live.cat !== undefined ? live.cat : slug ?? null;
  const optimistic = (patch: { sel?: Record<string, string[]>; sort?: string; cat?: string | null }) =>
    setPending((prev) => {
      const base = prev?.key === urlKey ? prev : { key: urlKey, sel: {} };
      return { ...base, ...patch, sel: { ...base.sel, ...patch.sel } };
    });
  const hasFilters = MULTI.some((k) => params.getAll(k).length > 0);

  // Susun query API dari URL
  const apiParams = new URLSearchParams();
  if (slug) apiParams.set("category", slug);
  if (q) apiParams.set("q", q);
  for (const k of MULTI) params.getAll(k).forEach((v) => apiParams.append(k, v));
  if (sort !== "populer") apiParams.set("sort", sort);
  if (page > 1) apiParams.set("page", String(page));
  const apiQuery = apiParams.toString();

  const list = useQuery({
    queryKey: ["products", apiQuery],
    queryFn: () => api.get<ProductList>(`/products${apiQuery ? "?" + apiQuery : ""}`),
    placeholderData: keepPreviousData,
    retry: (n, err) => !(err instanceof ApiError && err.status === 404) && n < 2,
  });
  const d = list.data;

  // Ganti halaman: gulir kembali ke atas daftar
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
  }, [page]);

  /** Ubah parameter URL; filter dan urutan selalu kembali ke halaman 1. */
  const update = (fn: (p: URLSearchParams) => void) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      fn(next);
      next.delete("page");
      return next;
    });
  };

  const toggle = (k: MultiKey, value: string, on: boolean) => {
    const cur = selected(k).filter((v) => v !== value);
    optimistic({ sel: { [k]: on ? [...cur, value] : cur } });
    update((p) => {
      const rest = p.getAll(k).filter((v) => v !== value);
      p.delete(k);
      rest.forEach((v) => p.append(k, v));
      if (on) p.append(k, value);
    });
  };

  const resetFilters = (e?: FormEvent) => {
    e?.preventDefault();
    optimistic({ sel: { type: [], brand: [], avail: [] } });
    update((p) => MULTI.forEach((k) => p.delete(k)));
  };

  /** Kategori berpindah halaman: tipe dan merek khusus per kategori, jadi ikut dibuang. */
  const goCategory = (target: string | null) => {
    optimistic({ cat: target });
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (sort !== "populer") next.set("sort", sort);
    params.getAll("avail").forEach((v) => next.append("avail", v));
    const s = next.toString();
    navigate((target ? `/katalog/${target}` : "/katalog") + (s ? "?" + s : ""));
  };

  const pageHref = (n: number) => {
    const next = new URLSearchParams(params);
    if (n > 1) next.set("page", String(n));
    else next.delete("page");
    const s = next.toString();
    return s ? `?${s}` : "?";
  };

  const notFound = list.error instanceof ApiError && list.error.status === 404;
  const catName = d?.category?.name ?? "";
  const title = q ? `Hasil pencarian "${q}"` : slug ? catName : "Semua produk";
  const intro = q
    ? `Produk yang nama, kode, atau mereknya cocok dengan "${q}"${catName ? ` di kategori ${catName}` : ""}.`
    : slug
      ? d?.category?.description ?? ""
      : "Semua bahan habis pakai untuk laboratorium dan klinik gigi. Semua stok tersimpan di gudang Medan.";
  const typeLegend = slug ? `Tipe ${catName.toLowerCase()}` : "Tipe";
  const brands = d ? [...d.facets.brands].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, "id")) : [];

  const start = d && d.total ? (d.page - 1) * d.pageSize + 1 : 0;
  const end = d ? Math.min(d.total, d.page * d.pageSize) : 0;

  if (notFound) {
    return (
      <Layout page="katalog" title="Kategori tidak ditemukan" active={slug}>
        <main className="wrap page katalog">
          <Crumbs items={[["Katalog", "/katalog"]]} current="Tidak ditemukan" />
          <div className="katalog__intro">
            <div className="katalog__heading">
              <h1>Kategori tidak ditemukan</h1>
            </div>
            <p>
              Kategori "{slug}" tidak ada di katalog. <Link className="link-underline" to="/katalog">Lihat semua produk</Link>
            </p>
          </div>
        </main>
      </Layout>
    );
  }

  return (
    <Layout page="katalog" title={q ? `Pencarian ${q}` : slug ? catName || "Katalog" : "Katalog"} active={slug}>
      <main className="wrap page katalog">
        <Crumbs
          items={[["Katalog", "/katalog"], ...(q && slug && catName ? [[catName, `/katalog/${slug}`] as [string, string]] : [])]}
          current={q ? "Pencarian" : slug ? catName : undefined}
        />

        <div className="katalog__intro">
          <div className="katalog__heading">
            <h1>{d || !slug ? title : " "}</h1>
            {d && <span>{d.total} produk</span>}
          </div>
          {intro && <p>{intro}</p>}
        </div>

        {!d ? (
          <LoadState error={list.error} label="Memuat produk" />
        ) : (
          <div className="katalog__body">
            <form
              className={"panel filter is-collapsible" + (open ? " is-open" : "")}
              aria-labelledby="filter-title"
              onSubmit={(e) => e.preventDefault()}
              onReset={resetFilters}
            >
              <div className="filter__head">
                <h2 id="filter-title">Filter</h2>
                <button className="filter__reset" type="reset">
                  Atur ulang
                </button>
                <button
                  className="filter__toggle"
                  type="button"
                  aria-expanded={open}
                  aria-controls="filter-groups"
                  onClick={() => setOpen((v) => !v)}
                >
                  {open ? "Sembunyikan filter" : "Tampilkan filter"}
                </button>
              </div>

              <div className="filter__groups" id="filter-groups">
                <fieldset className="filter__group">
                  <legend>Kategori</legend>
                  <div className="filter__opts">
                    {d.facets.categories.map((c) => (
                      <label className="filter__opt" key={c.slug}>
                        <input
                          type="checkbox"
                          name="kategori"
                          value={c.slug}
                          checked={shownCat === c.slug}
                          onChange={(e) => goCategory(e.target.checked ? c.slug : null)}
                        />
                        <span>{c.name}</span>
                        <span className="mono">{c.productCount}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                {d.facets.types.length > 0 && (
                  <FacetGroup legend={typeLegend} name="type" facets={d.facets.types} selected={selected("type")} onToggle={toggle} />
                )}
                {brands.length > 0 && (
                  <FacetGroup legend="Merek" name="brand" facets={brands} selected={selected("brand")} onToggle={toggle} />
                )}
                <FacetGroup
                  legend="Ketersediaan"
                  name="avail"
                  facets={d.facets.availability}
                  labels={AVAIL_LABEL}
                  selected={selected("avail")}
                  onToggle={toggle}
                />
              </div>
            </form>

            <section className="results" aria-labelledby="hasil-title" aria-busy={list.isFetching}>
              <h2 className="sr-only" id="hasil-title">
                {slug ? `Produk ${catName.toLowerCase()}` : "Daftar produk"}
              </h2>
              <div className="results__bar">
                <p className="results__count" aria-live="polite">
                  {d.total ? `Menampilkan ${start} sampai ${end} dari ${d.total} produk` : "Tidak ada produk yang cocok"}
                </p>
                <label className="results__sort-label" htmlFor="urutkan">
                  Urutkan
                </label>
                <select
                  className="results__sort"
                  id="urutkan"
                  name="urutkan"
                  value={shownSort}
                  onChange={(e) => {
                    const v = e.target.value;
                    optimistic({ sort: v });
                    update((p) => {
                      if (v === "populer") p.delete("sort");
                      else p.set("sort", v);
                    });
                  }}
                >
                  {SORTS.map(([v, label]) => (
                    <option key={v} value={v}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              {d.items.length > 0 ? (
                <Stagger
                  className="results__grid"
                  style={list.isPlaceholderData ? { opacity: 0.6 } : undefined}
                  animateKey={d.items.map((p) => p.id).join(",")}
                >
                  {d.items.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </Stagger>
              ) : (
                <div className="results__empty">
                  {hasFilters ? (
                    <>
                      Tidak ada produk yang cocok dengan filter.{" "}
                      <button className="link-underline" type="button" onClick={() => resetFilters()} style={{ fontSize: "inherit" }}>
                        Atur ulang filter
                      </button>
                    </>
                  ) : q ? (
                    <>
                      Tidak ada produk untuk "{q}". Coba kata kunci lain atau{" "}
                      <Link className="link-underline" to="/katalog" style={{ fontSize: "inherit" }}>
                        lihat semua produk
                      </Link>
                      .
                    </>
                  ) : (
                    "Belum ada produk di kategori ini."
                  )}
                </div>
              )}

              {d.pages > 1 && (
                <nav className="pager" aria-label="Halaman katalog">
                  {d.page > 1 && (
                    <Link className="btn btn--secondary pager__next" to={pageHref(d.page - 1)} rel="prev">
                      <Icon name="arrow-ink" className="pager__prev-icon" />
                      Sebelumnya
                    </Link>
                  )}
                  {pageNumbers(d.page, d.pages).map((n, i) =>
                    n === null ? (
                      <span key={`gap${i}`} className="pager__gap" aria-hidden="true">
                        ...
                      </span>
                    ) : (
                      <Link
                        key={n}
                        className={"pager__num" + (n === d.page ? " is-current" : "")}
                        to={pageHref(n)}
                        aria-current={n === d.page ? "page" : undefined}
                        aria-label={n === d.page ? undefined : `Halaman ${n}`}
                      >
                        {n}
                      </Link>
                    ),
                  )}
                  {d.page < d.pages && (
                    <Link className="btn btn--secondary pager__next" to={pageHref(d.page + 1)} rel="next">
                      Berikutnya
                      <Icon name="arrow-ink" />
                    </Link>
                  )}
                </nav>
              )}
            </section>
          </div>
        )}
      </main>
    </Layout>
  );
}

function Crumbs({ items, current }: { items: [string, string][]; current?: string }) {
  // Tanpa `current`, butir terakhir (Katalog) menjadi halaman aktif
  const links = current ? items : items.slice(0, -1);
  const last = current ?? items[items.length - 1][0];
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <ol>
        <li>
          <Link to="/">Beranda</Link>
        </li>
        {links.map(([label, href]) => (
          <li key={href}>
            <Icon name="chev-right" size={14} />
            <Link to={href}>{label}</Link>
          </li>
        ))}
        <li>
          <Icon name="chev-right" size={14} />
          <span aria-current="page">{last}</span>
        </li>
      </ol>
    </nav>
  );
}

function FacetGroup({
  legend,
  name,
  facets,
  labels,
  selected,
  onToggle,
}: {
  legend: string;
  name: MultiKey;
  facets: Facet[];
  labels?: Record<string, string>;
  selected: string[];
  onToggle: (k: MultiKey, value: string, on: boolean) => void;
}) {
  return (
    <fieldset className="filter__group">
      <legend>{legend}</legend>
      <div className="filter__opts">
        {facets.map((f) => (
          <label className="filter__opt" key={f.value}>
            <input
              type="checkbox"
              name={name}
              value={f.value}
              checked={selected.includes(f.value)}
              onChange={(e) => onToggle(name, f.value, e.target.checked)}
            />
            <span>{labels?.[f.value] ?? f.value}</span>
            <span className="mono">{f.count}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Nomor halaman yang ditampilkan; null berarti celah ("..."). */
function pageNumbers(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const set = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1] > 1) out.push(null);
    out.push(n);
  });
  return out;
}
