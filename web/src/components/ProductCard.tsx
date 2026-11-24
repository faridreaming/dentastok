import { Link } from "react-router";
import type { Product } from "../lib/api";
import { rupiah } from "../lib/format";
import { useAddToCart, useStockAlert } from "../lib/hooks";
import { Icon, ProductPhoto, StockStatus } from "./ui";

/** Kartu produk (.card dari style.css), dipakai di Beranda dan Katalog. */
export function ProductCard({ product: p }: { product: Product }) {
  const add = useAddToCart();
  const alert = useStockAlert();
  const href = `/produk/${encodeURIComponent(p.code)}`;
  return (
    <article className="card">
      <Link className="card__media" to={href} tabIndex={-1} aria-hidden="true">
        <ProductPhoto photo={p.photo} alt={p.name} />
      </Link>
      <div className="card__body">
        <div className="card__meta">
          <span className="mono">{p.code}</span>
          <span className="dot" />
          <span>{p.brand}</span>
        </div>
        <h3 className="card__name">
          <Link to={href}>{p.name}</Link>
        </h3>
        <div className="price">
          <strong>{rupiah(p.price)}</strong>
          <span>/ {p.unit}</span>
        </div>
        <StockStatus stock={p.stock} restockDate={p.restockDate} />
        <div className="card__action">
          {p.stock > 0 ? (
            <button
              className="btn btn--secondary btn--block"
              type="button"
              aria-busy={add.isPending}
              onClick={() => add.mutate({ productId: p.id, name: p.shortName })}
            >
              <Icon name="plus" />
              Tambah ke keranjang
            </button>
          ) : (
            <button className="btn btn--secondary btn--block" type="button" onClick={() => alert.mutate({ code: p.code, name: p.shortName })}>
              Kabari saat tersedia
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
