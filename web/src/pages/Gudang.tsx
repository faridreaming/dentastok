import { useQuery } from "@tanstack/react-query";
import { useRef, type KeyboardEvent } from "react";
import { useSearchParams } from "react-router";
import { Layout } from "../components/Layout";
import { api } from "../lib/api";
import { KategoriTab } from "./Gudang/Kategori";
import { LaporanTab } from "./Gudang/Laporan";
import { OrdersTab } from "./Gudang/Pesanan";
import { ProdukTab } from "./Gudang/Produk";
import type { AdminOrders, AdminProduct, AdminReview } from "./Gudang/shared";
import { ReviewsTab } from "./Gudang/Ulasan";

/** Panel gudang (role gudang). Setiap tab ada di folder ./Gudang. */
type Tab = "laporan" | "pesanan" | "produk" | "kategori" | "ulasan";
const TABS: { id: Tab; label: string }[] = [
  { id: "pesanan", label: "Pesanan" },
  { id: "produk", label: "Produk" },
  { id: "kategori", label: "Kategori" },
  { id: "ulasan", label: "Ulasan" },
  { id: "laporan", label: "Laporan" },
];

export function Gudang() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab: Tab = TABS.some((t) => t.id === raw) ? (raw as Tab) : "pesanan";
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});

  // Ringkasan untuk angka di tab
  const counts = useQuery({ queryKey: ["admin", "orders", ""], queryFn: () => api.get<AdminOrders>("/admin/orders") });
  const products = useQuery({ queryKey: ["admin", "products"], queryFn: () => api.get<{ products: AdminProduct[] }>("/admin/products") });
  const reviews = useQuery({ queryKey: ["admin", "reviews"], queryFn: () => api.get<{ reviews: AdminReview[] }>("/admin/reviews") });

  const badge: Partial<Record<Tab, number | undefined>> = {
    pesanan: counts.data?.counts.diproses ?? (counts.data ? 0 : undefined),
    produk: products.data?.products.filter((p) => p.isActive && p.stock <= 6).length,
    ulasan: reviews.data?.reviews.filter((r) => r.status === "menunggu").length,
  };
  const badgeTitle: Partial<Record<Tab, string>> = {
    pesanan: "pesanan perlu diproses",
    produk: "produk menipis atau habis",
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
          <p className="gudang__lead">Pantau penjualan, proses pesanan, kelola produk dan kategori, lalu tampilkan ulasan lab.</p>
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
                {(badge[t.id] ?? 0) > 0 && (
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
          {tab === "laporan" && <LaporanTab />}
          {tab === "pesanan" && <OrdersTab />}
          {tab === "produk" && <ProdukTab query={products} />}
          {tab === "kategori" && <KategoriTab />}
          {tab === "ulasan" && <ReviewsTab query={reviews} />}
        </section>
      </main>
    </Layout>
  );
}
