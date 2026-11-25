import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Layout } from "../components/Layout";
import { useToast } from "../components/Toast";
import { Icon, LoadState, ProductPhoto, StockStatus } from "../components/ui";
import { api, type Cart, type CartItem } from "../lib/api";
import { rupiah } from "../lib/format";
import { useCart } from "../lib/hooks";

/** Jeda sebelum jumlah baru dikirim ke server, supaya klik beruntun cukup satu permintaan. */
const QTY_DEBOUNCE_MS = 350;

/**
 * Jumlah barang di keranjang dengan pembaruan optimis.
 * Angka di layar langsung berubah; PATCH dikirim setelah jeda singkat dan per produk
 * dijalankan berurutan, sehingga balasan lama tidak menimpa pilihan terbaru.
 */
function useCartQuantities() {
  const qc = useQueryClient();
  const toast = useToast();
  const [overrides, setOverrides] = useState<Record<number, number>>({});
  const wanted = useRef<Record<number, number>>({});
  const timers = useRef<Record<number, number>>({});
  const chains = useRef<Record<number, Promise<void>>>({});

  const send = useCallback(
    (productId: number) => {
      window.clearTimeout(timers.current[productId]);
      delete timers.current[productId];
      const qty = wanted.current[productId];
      if (qty === undefined) return chains.current[productId] ?? Promise.resolve();
      const run = async () => {
        try {
          const cart = await api.patch<Cart>(`/cart/items/${productId}`, { qty });
          qc.setQueryData(["cart"], cart);
        } catch (err) {
          toast((err as Error).message);
          void qc.invalidateQueries({ queryKey: ["cart"] });
          delete wanted.current[productId];
          setOverrides((o) => {
            const next = { ...o };
            delete next[productId];
            return next;
          });
          return;
        }
        // Hapus angka sementara hanya bila tidak ada klik baru selama permintaan berjalan.
        if (wanted.current[productId] === qty) {
          delete wanted.current[productId];
          setOverrides((o) => {
            const next = { ...o };
            delete next[productId];
            return next;
          });
        }
      };
      const p = (chains.current[productId] ?? Promise.resolve()).then(run);
      chains.current[productId] = p;
      return p;
    },
    [qc, toast],
  );

  const setQty = useCallback(
    (productId: number, qty: number) => {
      wanted.current[productId] = qty;
      setOverrides((o) => ({ ...o, [productId]: qty }));
      window.clearTimeout(timers.current[productId]);
      timers.current[productId] = window.setTimeout(() => void send(productId), QTY_DEBOUNCE_MS);
    },
    [send],
  );

  /** Batalkan perubahan jumlah yang belum terkirim (mis. barangnya dihapus). */
  const cancel = useCallback((productId: number) => {
    window.clearTimeout(timers.current[productId]);
    delete timers.current[productId];
    delete wanted.current[productId];
    setOverrides((o) => {
      const next = { ...o };
      delete next[productId];
      return next;
    });
  }, []);

  /** Kirim semua perubahan yang masih menunggu dan tunggu sampai selesai. */
  const flush = useCallback(async () => {
    const ids = new Set([...Object.keys(timers.current), ...Object.keys(chains.current)].map(Number));
    await Promise.all([...ids].map((id) => (timers.current[id] !== undefined ? send(id) : chains.current[id])));
  }, [send]);

  const hasPending = () => Object.keys(timers.current).length > 0 || Object.keys(wanted.current).length > 0;

  // Saat meninggalkan halaman, perubahan yang belum terkirim tetap dikirim.
  useEffect(() => {
    const t = timers.current;
    return () => {
      Object.keys(t).forEach((id) => void send(Number(id)));
    };
  }, [send]);

  return { overrides, setQty, cancel, flush, hasPending };
}

export function Keranjang() {
  const cart = useCart();
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const { overrides, setQty, cancel, flush, hasPending } = useCartQuantities();
  const [leaving, setLeaving] = useState(false);

  const remove = useMutation({
    mutationFn: (item: CartItem) => api.del<Cart>(`/cart/items/${item.product.id}`),
    onMutate: async (item) => {
      cancel(item.product.id);
      await qc.cancelQueries({ queryKey: ["cart"] });
      const prev = qc.getQueryData<Cart>(["cart"]);
      if (prev) {
        const items = prev.items.filter((i) => i.product.id !== item.product.id);
        qc.setQueryData<Cart>(["cart"], { ...prev, items, summary: { ...prev.summary, productCount: items.length } });
      }
      return { prev };
    },
    onSuccess: (data, item) => {
      qc.setQueryData(["cart"], data);
      toast(`${item.product.shortName} dihapus dari keranjang`);
    },
    onError: (err, _item, ctx) => {
      if (ctx?.prev) qc.setQueryData(["cart"], ctx.prev);
      toast(err.message);
    },
  });

  const data = cart.data;
  const isSubscriber = data?.summary.isSubscriber ?? false;
  const rows = (data?.items ?? []).map((item) => {
    const qty = overrides[item.product.id] ?? item.qty;
    const unit = isSubscriber && item.product.subscriberPrice != null ? item.product.subscriberPrice : item.product.price;
    return { item, qty, lineTotal: item.product.price * qty, discount: (item.product.price - unit) * qty };
  });
  const products = rows.length;
  // Produk yang sudah tidak dijual tidak ikut dihitung di ringkasan.
  const archived = rows.filter((r) => !r.item.product.isActive);
  const buyable = rows.filter((r) => r.item.product.isActive);
  const units = buyable.reduce((s, r) => s + r.qty, 0);
  const subtotal = buyable.reduce((s, r) => s + r.lineTotal, 0);
  const discount = buyable.reduce((s, r) => s + r.discount, 0);
  const shipping = buyable.length ? (data?.summary.shipping ?? 0) : 0;
  const total = buyable.length ? Math.max(0, subtotal - discount + shipping) : 0;
  const overStock = rows.some((r) => r.item.product.isActive && r.qty > r.item.product.stock);
  const canCheckout = products > 0 && !overStock && archived.length === 0;

  const onRemove = (item: CartItem, el: HTMLElement) => {
    // Pindahkan fokus ke tombol Hapus barang sebelahnya, atau ke tautan katalog bila keranjang kosong.
    const article = el.closest("[data-item]");
    const sibling = (article?.nextElementSibling ?? article?.previousElementSibling) as HTMLElement | null;
    remove.mutate(item);
    window.setTimeout(() => {
      const target = sibling?.querySelector<HTMLElement>("[data-remove]") ?? document.querySelector<HTMLElement>("[data-cart-empty] a");
      target?.focus();
    }, 50);
  };

  const goCheckout = async (e: MouseEvent<HTMLAnchorElement>) => {
    if (!canCheckout) {
      e.preventDefault();
      return;
    }
    if (!hasPending()) return;
    e.preventDefault();
    setLeaving(true);
    try {
      await flush();
      navigate("/checkout");
    } finally {
      setLeaving(false);
    }
  };

  return (
    <Layout page="keranjang" title="Keranjang" activeLink="keranjang">
      <main className="wrap page cart">
        <div className="cart__title">
          <h1>Keranjang</h1>
          {data && (
            <p>
              {products} produk, {rows.reduce((s, r) => s + r.qty, 0)} barang
            </p>
          )}
        </div>

        {cart.isPending || cart.error ? (
          <LoadState error={cart.error} label="Memuat keranjang" />
        ) : (
          <div className="cart__body">
            <section className="panel cart-list" aria-labelledby="daftar-barang">
              <h2 className="sr-only" id="daftar-barang">
                Daftar barang
              </h2>
              <div className="cart-list__head" aria-hidden="true">
                <span className="col-product">Produk</span>
                <span className="col-price">Harga satuan</span>
                <span className="col-qty">Jumlah</span>
                <span className="col-sub">Subtotal</span>
              </div>

              {products > 0 && (
                <div className="cart-list__items">
                  {rows.map(({ item, qty, lineTotal }) => (
                    <CartRow
                      key={item.product.id}
                      item={item}
                      qty={qty}
                      lineTotal={lineTotal}
                      onQty={(n) => setQty(item.product.id, n)}
                      onRemove={(el) => onRemove(item, el)}
                    />
                  ))}
                </div>
              )}

              {products === 0 && (
                <div className="cart-list__empty" data-cart-empty>
                  <p>Keranjang Anda kosong.</p>
                  <Link className="link-arrow" to="/katalog">
                    Lihat katalog
                    <Icon name="arrow-green" />
                  </Link>
                </div>
              )}

              <div className="cart-list__foot">
                <p>Pesanan ini rutin? Simpan sebagai daftar supaya bulan depan cukup satu klik.</p>
                <button
                  className="link-arrow"
                  type="button"
                  onClick={() => toast(products ? "Keranjang disimpan sebagai daftar rutin" : "Keranjang masih kosong")}
                >
                  Simpan daftar
                  <Icon name="arrow-green" />
                </button>
              </div>
            </section>

            <aside className="panel summary" aria-labelledby="ringkasan">
              <h2 className="summary__title" id="ringkasan">
                Ringkasan
              </h2>
              <div className="summary__row">
                <span>Subtotal, {units} barang</span>
                <strong>{rupiah(subtotal)}</strong>
              </div>
              <div className="summary__row">
                <span>Ongkos kirim reguler Medan</span>
                <strong>{rupiah(shipping)}</strong>
              </div>
              {discount > 0 && (
                <div className="summary__row">
                  <span>Diskon langganan lab</span>
                  <strong className="summary__discount">-{rupiah(discount)}</strong>
                </div>
              )}
              <hr className="summary__line" />
              <div className="summary__total">
                <span>Total</span>
                <strong aria-live="polite">{rupiah(total)}</strong>
              </div>
              <Link
                className="btn btn--primary btn--block summary__cta"
                to="/checkout"
                onClick={goCheckout}
                aria-disabled={!canCheckout || leaving ? true : undefined}
                aria-busy={leaving || undefined}
                tabIndex={canCheckout ? undefined : -1}
              >
                Lanjut ke checkout
                <Icon name="arrow-white" />
              </Link>
              {archived.length > 0 && (
                <p className="summary__warn" role="status">
                  {archived.length === 1
                    ? `${archived[0].item.product.shortName} sudah tidak dijual. Hapus dulu dari keranjang sebelum checkout.`
                    : `${archived.length} produk sudah tidak dijual. Hapus dulu dari keranjang sebelum checkout.`}
                </p>
              )}
              {overStock && (
                <p className="summary__warn" role="status">
                  Jumlah beberapa barang melebihi stok gudang. Sesuaikan dulu sebelum checkout.
                </p>
              )}
              <p className="summary__note">
                <Icon name="doc-2" size={18} />
                Faktur dikirim otomatis ke email lab setelah pembayaran berhasil.
              </p>
            </aside>
          </div>
        )}
      </main>
    </Layout>
  );
}

function CartRow({
  item,
  qty,
  lineTotal,
  onQty,
  onRemove,
}: {
  item: CartItem;
  qty: number;
  lineTotal: number;
  onQty: (qty: number) => void;
  onRemove: (el: HTMLElement) => void;
}) {
  const p = item.product;
  const href = `/produk/${encodeURIComponent(p.code)}`;
  const gone = !p.isActive;
  const max = Math.max(p.stock, 1);
  const over = !gone && qty > p.stock;
  const minusRef = useRef<HTMLButtonElement>(null);
  const plusRef = useRef<HTMLButtonElement>(null);

  const step = (d: -1 | 1) => {
    const next = Math.min(Math.max(1, qty + d), Math.max(max, d < 0 ? qty - 1 : max));
    if (next === qty) return;
    onQty(next);
    // Tombol yang baru saja nonaktif kehilangan fokus; pindahkan ke tombol sebelahnya.
    if ((d < 0 && next <= 1) || (d > 0 && next >= max)) (d < 0 ? plusRef : minusRef).current?.focus();
  };

  return (
    <article className={"item" + (gone ? " item--gone" : "")} data-item>
      <div className="item__product">
        <Link className="item__foto-link" to={href} tabIndex={-1} aria-hidden="true">
          <ProductPhoto className="item__foto" photo={p.photo} alt={p.shortName} />
        </Link>
        <div className="item__info">
          <h3 className="item__name">
            <Link to={href}>{p.name}</Link>
          </h3>
          <div className="card__meta">
            <span className="mono">{p.code}</span>
            <span className="dot" />
            <span>{p.brand}</span>
          </div>
          <div className="item__extra">
            {gone ? <span className="item__gone">Sudah tidak dijual</span> : <StockStatus stock={p.stock} restockDate={p.restockDate} />}
            <button className="item__remove" type="button" data-remove onClick={(e) => onRemove(e.currentTarget)}>
              Hapus<span className="sr-only"> {p.shortName} dari keranjang</span>
            </button>
          </div>
          {gone && (
            <p className="item__warn" role="alert">
              Produk ini diarsipkan gudang dan tidak bisa dipesan lagi.{" "}
              <button type="button" onClick={(e) => onRemove(e.currentTarget)}>
                Hapus dari keranjang
              </button>
            </p>
          )}
          {over && (
            <p className="item__warn" role="alert">
              {p.stock > 0 ? `Stok tinggal ${p.stock} ${p.unit}.` : "Stok sedang habis."}{" "}
              {p.stock > 0 ? (
                <button type="button" onClick={() => onQty(p.stock)}>
                  Ubah jadi {p.stock}
                </button>
              ) : (
                <button type="button" onClick={(e) => onRemove(e.currentTarget)}>
                  Hapus dari keranjang
                </button>
              )}
            </p>
          )}
        </div>
      </div>
      <p className="item__price">
        <span className="item__label">Harga satuan </span>
        {rupiah(p.price)}
      </p>
      <div className="item__qty">
        <div className="stepper" role="group" aria-label={`Jumlah ${p.shortName}`}>
          <button ref={minusRef} type="button" aria-label="Kurangi" disabled={gone || qty <= 1} onClick={() => step(-1)}>
            <Icon name="minus" />
          </button>
          <output className="stepper__value" aria-live="polite">
            {qty}
          </output>
          <button ref={plusRef} type="button" aria-label="Tambah" disabled={gone || qty >= max} onClick={() => step(1)}>
            <Icon name="plus" />
          </button>
        </div>
      </div>
      <p className="item__sub">{rupiah(lineTotal)}</p>
    </article>
  );
}
