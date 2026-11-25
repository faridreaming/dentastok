import { useMutation, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useToast } from "../../components/Toast";
import { LoadState, ProductPhoto, StockStatus } from "../../components/ui";
import { api } from "../../lib/api";
import { rupiah, stockInfo } from "../../lib/format";
import { type AdminCategory, type AdminProductDetail, type DeleteResult, useRefreshCatalog } from "./catalog";
import { ConfirmDialog } from "./Dialog";
import { ProductDrawer } from "./ProductForm";
import { FilterChip, type AdminProduct } from "./shared";

/** Tab Produk: daftar dengan ubah cepat stok/harga, plus tambah, ubah lengkap, hapus/arsipkan, dan aktifkan lagi. */

type Filter = "semua" | "menipis" | "habis" | "diminta" | "arsip";

export function ProdukTab({ query }: { query: UseQueryResult<{ products: AdminProduct[] }> }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("semua");
  const [cat, setCat] = useState("");
  const [editing, setEditing] = useState<{ id: number | null } | null>(null);
  const [deleting, setDeleting] = useState<AdminProduct | null>(null);
  const all = query.data?.products;

  const categories = useQuery({
    queryKey: ["admin", "categories"],
    queryFn: () => api.get<{ categories: AdminCategory[] }>("/admin/categories").then((d) => d.categories),
  });

  const inCat = useMemo(() => (all ?? []).filter((p) => !cat || p.category.slug === cat), [all, cat]);
  const groups = useMemo(() => {
    const active = inCat.filter((p) => p.isActive);
    const archived = inCat.filter((p) => !p.isActive);
    return {
      semua: [...active, ...archived],
      menipis: active.filter((p) => stockInfo(p).level === "low"),
      habis: active.filter((p) => p.stock <= 0),
      diminta: active.filter((p) => p.alertCount > 0),
      arsip: archived,
    };
  }, [inCat]);

  const needle = q.trim().toLowerCase();
  const shown = groups[filter].filter(
    (p) => !needle || p.code.toLowerCase().includes(needle) || p.name.toLowerCase().includes(needle) || p.brand.toLowerCase().includes(needle),
  );

  if (query.isPending || query.error) return <LoadState error={query.error} label="Memuat produk" />;

  const activeCount = all!.filter((p) => p.isActive).length;
  const archivedCount = all!.length - activeCount;
  const catId = categories.data?.find((c) => c.slug === cat)?.id;

  return (
    <div className="gd-stack">
      <div className="gd-head">
        <p className="gd-head__note">
          <strong>{activeCount} produk tampil di toko</strong>
          {archivedCount > 0 && <span>, {archivedCount} diarsipkan</span>}
        </p>
        <button type="button" className="btn btn--primary" onClick={() => setEditing({ id: null })}>
          <img src="/icons/plus-white.svg" alt="" />
          Tambah produk
        </button>
      </div>

      <div className="gd-toolbar">
        <div className="gd-filters" role="group" aria-label="Saring produk">
          <FilterChip active={filter === "semua"} onClick={() => setFilter("semua")} label="Semua" count={groups.semua.length} />
          <FilterChip active={filter === "menipis"} onClick={() => setFilter("menipis")} label="Menipis" count={groups.menipis.length} />
          <FilterChip active={filter === "habis"} onClick={() => setFilter("habis")} label="Habis" count={groups.habis.length} />
          <FilterChip active={filter === "diminta"} onClick={() => setFilter("diminta")} label="Diminta lab" count={groups.diminta.length} />
          <FilterChip active={filter === "arsip"} onClick={() => setFilter("arsip")} label="Diarsipkan" count={groups.arsip.length} />
        </div>
        <div className="gd-toolbar__right">
          <label className="gd-select">
            <span className="sr-only">Saring kategori</span>
            <select value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="">Semua kategori</option>
              {(categories.data ?? []).map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name} ({c.productCount})
                </option>
              ))}
            </select>
          </label>
          <div className="gd-search">
            <img src="/icons/search.svg" width={16} height={16} alt="" />
            <label className="sr-only" htmlFor="cari-stok">
              Cari produk di gudang
            </label>
            <input id="cari-stok" type="search" placeholder="Cari kode, nama, atau merek" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="panel gd-empty">
          {filter === "arsip" && !needle ? (
            <>
              <strong>Belum ada produk yang diarsipkan</strong>
              <span>Produk yang sudah pernah dipesan lalu dihapus akan diarsipkan di sini dan bisa diaktifkan lagi.</span>
            </>
          ) : (
            <>
              <strong>Tidak ada produk yang cocok</strong>
              <span>Coba kata kunci lain, pilih Semua kategori, atau saringan Semua.</span>
            </>
          )}
        </div>
      ) : (
        <div className="panel gd-table gd-table--stock gd-table--produk">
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
              <ProductRow
                key={`${p.id}-${p.stock}-${p.price}-${p.restockDate ?? ""}-${p.isActive}`}
                product={p}
                onEdit={() => setEditing({ id: p.id })}
                onDelete={() => setDeleting(p)}
              />
            ))}
          </ul>
          <p className="gd-foot">Stok dan harga yang diubah langsung terlihat di katalog. Pakai Ubah untuk nama, konten, spesifikasi, dan foto.</p>
        </div>
      )}

      {editing && <ProductDrawer productId={editing.id} defaultCategory={catId} onClose={() => setEditing(null)} />}
      {deleting && <DeleteProduct product={deleting} onClose={() => setDeleting(null)} />}
    </div>
  );
}

function ProductRow({ product: p, onEdit, onDelete }: { product: AdminProduct; onEdit: () => void; onDelete: () => void }) {
  const toast = useToast();
  const refresh = useRefreshCatalog();
  const [stock, setStock] = useState(String(p.stock));
  const [price, setPrice] = useState(String(p.price));
  const [restock, setRestock] = useState(p.restockDate ?? "");
  const [error, setError] = useState<string | null>(null);
  const archived = !p.isActive;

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

  const restore = useMutation({
    mutationFn: () => api.patch(`/admin/products/${p.id}`, { isActive: true }),
    onSuccess: async () => {
      toast(`${p.shortName} tampil lagi di toko`);
      await refresh();
    },
    onError: (err) => setError(err.message),
  });

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!dirty || save.isPending) return;
    if (!Number.isInteger(stockNum) || stockNum < 0 || stockNum > 100000) return setError("Stok harus angka 0 sampai 100.000.");
    if (!Number.isInteger(priceNum) || priceNum < 1) return setError("Harga harus angka rupiah, minimal 1.");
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
    <li className={"gd-row" + (dirty ? " is-dirty" : "") + (archived ? " is-archived" : "")}>
      <form className="gd-row__form" onSubmit={onSubmit} aria-label={`Ubah cepat ${p.shortName}`}>
        <div className="gd-cell gd-cell--code">
          <span className="mono">{p.code}</span>
        </div>
        <div className="gd-cell gd-cell--product">
          <div className="gd-prod">
            <ProductPhoto photo={p.photo} className="gd-prod__thumb" />
            <div className="gd-prod__text">
              <strong>
                {archived ? (
                  p.name
                ) : (
                  <Link to={`/produk/${encodeURIComponent(p.code)}`} className="gd-prod__link">
                    {p.name}
                  </Link>
                )}
              </strong>
              <span className="gd-sub">
                {p.category.name}, {p.brand}
              </span>
              {archived && <span className="gd-tag-archived">Diarsipkan, tidak tampil di toko</span>}
            </div>
          </div>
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
              min={1}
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
            {dirty ? (
              <>
                <button type="button" className="gd-reset" onClick={reset} disabled={save.isPending}>
                  Batal
                </button>
                <button type="submit" className="btn btn--sm btn--primary" disabled={save.isPending} aria-busy={save.isPending}>
                  {save.isPending ? "Menyimpan" : "Simpan"}
                </button>
              </>
            ) : archived ? (
              <>
                <button type="button" className="btn btn--sm btn--secondary" onClick={onEdit} aria-label={`Ubah ${p.shortName}`}>
                  Ubah
                </button>
                <button
                  type="button"
                  className="btn btn--sm btn--primary"
                  onClick={() => !restore.isPending && restore.mutate()}
                  disabled={restore.isPending}
                  aria-busy={restore.isPending}
                >
                  {restore.isPending ? "Mengaktifkan" : "Aktifkan lagi"}
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn btn--sm btn--secondary" onClick={onEdit} aria-label={`Ubah ${p.shortName}`}>
                  Ubah
                </button>
                <button type="button" className="btn btn--sm gd-btn-danger" onClick={onDelete} aria-label={`Hapus ${p.shortName}`}>
                  Hapus
                </button>
              </>
            )}
          </div>
        </div>
      </form>
    </li>
  );
}

/** Konfirmasi hapus: cek riwayat pesanan dulu, lalu jelaskan apakah produk dihapus permanen atau diarsipkan. */
function DeleteProduct({ product: p, onClose }: { product: AdminProduct; onClose: () => void }) {
  const toast = useToast();
  const refresh = useRefreshCatalog();
  const [error, setError] = useState<string | null>(null);
  const detail = useQuery({
    queryKey: ["admin", "product", p.id],
    queryFn: () => api.get<{ product: AdminProductDetail }>(`/admin/products/${p.id}`).then((d) => d.product),
    gcTime: 0,
  });
  const del = useMutation({
    mutationFn: () => api.del<DeleteResult>(`/admin/products/${p.id}`),
    onSuccess: async (r) => {
      toast(r.message);
      onClose();
      await refresh();
    },
    onError: (err) => setError(err.message),
  });

  const used = detail.data ? detail.data.orderLines > 0 : null;

  return (
    <ConfirmDialog
      title={used ? `Arsipkan ${p.shortName}?` : `Hapus ${p.shortName}?`}
      confirmLabel={used ? "Arsipkan" : "Hapus permanen"}
      pendingLabel={used ? "Mengarsipkan" : "Menghapus"}
      pending={del.isPending}
      confirmDisabled={!detail.data}
      error={error ?? detail.error?.message}
      onConfirm={() => !del.isPending && detail.data && del.mutate()}
      onClose={onClose}
    >
      <div className="gd-confirm-prod">
        <ProductPhoto photo={p.photo} className="gd-prod__thumb" />
        <div>
          <span className="mono">{p.code}</span>
          <strong>{p.name}</strong>
        </div>
      </div>
      {detail.isPending ? (
        <p className="gd-sub" aria-busy="true">
          Memeriksa riwayat pesanan...
        </p>
      ) : used ? (
        <>
          <p>
            Produk ini sudah ada di <strong>{detail.data!.orderLines} baris pesanan</strong> (terjual {detail.data!.unitsSold} {p.unit}), jadi tidak bisa dihapus permanen
            karena riwayat dan faktur lab masih merujuknya.
          </p>
          <ul className="gd-bullets">
            <li>Hilang dari katalog, pencarian, dan beranda.</li>
            <li>Dikeluarkan dari keranjang lab.</li>
            <li>Tetap terlihat di riwayat pesanan dan faktur.</li>
            <li>Bisa diaktifkan lagi dari saringan Diarsipkan.</li>
          </ul>
        </>
      ) : detail.data ? (
        <p>
          Produk ini belum pernah dipesan, jadi akan <strong>dihapus permanen</strong> beserta fotonya. Tindakan ini tidak bisa dibatalkan.
        </p>
      ) : null}
    </ConfirmDialog>
  );
}
