import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, useNavigate, useSearchParams } from "react-router";
import { api, type Category } from "../lib/api";
import { bump, usePageEnter } from "../lib/motion";
import { useCart, useLogout, useMe } from "../lib/hooks";
import { Icon } from "./ui";

/** Kategori untuk menu navigasi, diambil dari database (bisa diubah di panel gudang). */
function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: () => api.get<{ categories: Category[] }>("/categories").then((d) => d.categories),
    staleTime: 5 * 60_000,
  });
}

/**
 * Kerangka halaman: header, isi, footer.
 * `page` menjadi kelas .pg-<page> yang membungkus seluruh halaman, sehingga CSS halaman
 * (styles/pages/<page>.css) hanya berlaku di halaman itu.
 */
export function Layout({
  page,
  title,
  active,
  activeLink,
  header = true,
  footer = true,
  children,
}: {
  page: string;
  title?: string;
  active?: string;
  activeLink?: "riwayat" | "keranjang" | "akun";
  header?: boolean;
  footer?: boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    document.title = title ? `${title} | DentaStok` : "DentaStok: bahan lab dan klinik gigi, stok terlihat";
  }, [title]);

  // Isi halaman muncul berurutan saat halaman dibuka (GSAP, mati bila "kurangi gerakan")
  const root = useRef<HTMLDivElement>(null);
  usePageEnter(root, "main > *");

  return (
    <div className={`pg-${page}`} ref={root}>
      {header && <SiteHeader active={active} activeLink={activeLink} />}
      {children}
      {footer && <SiteFooter />}
    </div>
  );
}

function SiteHeader({ active, activeLink }: { active?: string; activeLink?: string }) {
  const me = useMe();
  const cart = useCart();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const searchRef = useRef<HTMLInputElement>(null);
  const categories = useCategories();
  const count = cart.data?.summary.productCount ?? 0;

  // Badge keranjang memantul saat jumlah produk bertambah
  const badgeRef = useRef<HTMLSpanElement>(null);
  const prevCount = useRef(count);
  useEffect(() => {
    if (count > prevCount.current) bump(badgeRef.current);
    prevCount.current = count;
  }, [count]);

  // Tombol "/" memfokuskan pencarian
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (e.key === "/" && !["input", "textarea", "select"].includes(tag)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const onSearch = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const q = new FormData(e.currentTarget).get("q")?.toString().trim();
    navigate(q ? `/katalog?q=${encodeURIComponent(q)}` : "/katalog");
  };

  return (
    <header>
      <div className="topbar">
        <div className="wrap">
          <div className="topbar__left">
            <Icon name="truck" />
            <span>Pesanan sebelum 14.00 WIB dikirim hari ini untuk zona Medan</span>
          </div>
          <div className="topbar__right">
            <span>WhatsApp 0812 3456 7890</span>
            <span>Senin sampai Sabtu, 08.00 sampai 17.00</span>
          </div>
        </div>
      </div>
      <div className="mainbar">
        <div className="wrap">
          <Link className="logo" to="/" aria-label="DentaStok, beranda">
            DentaStok
            <img src="/icons/logo-mark.svg" width={7} height={13} alt="" />
          </Link>
          <form className="search" role="search" onSubmit={onSearch}>
            <Icon name="search" size={18} />
            <label className="sr-only" htmlFor="q">
              Cari produk
            </label>
            <input
              ref={searchRef}
              id="q"
              name="q"
              type="search"
              placeholder="Cari bahan, merek, atau kode produk"
              autoComplete="off"
              defaultValue={params.get("q") ?? ""}
              key={params.get("q") ?? ""}
            />
            <span className="kbd" aria-hidden="true">
              /
            </span>
          </form>
          <nav className="mainbar__links" aria-label="Akun">
            <Link
              className={"mainbar__link mainbar__link--hide-sm" + (activeLink === "riwayat" ? " is-active" : "")}
              aria-current={activeLink === "riwayat" ? "page" : undefined}
              to="/riwayat"
            >
              Riwayat pesanan
            </Link>
            {me.data ? <AccountMenu active={activeLink === "akun"} /> : <Link className="mainbar__link" to="/masuk">Akun</Link>}
            <Link
              className={"cart-btn" + (activeLink === "keranjang" ? " is-active" : "")}
              aria-current={activeLink === "keranjang" ? "page" : undefined}
              to="/keranjang"
            >
              <Icon name="bag" size={18} />
              Keranjang
              {count > 0 && (
                <span className="cart-btn__count" ref={badgeRef}>
                  {count}
                </span>
              )}
            </Link>
          </nav>
        </div>
      </div>
      <nav className="catnav" aria-label="Kategori bahan">
        <div className="wrap">
          {(categories.data ?? []).map((c) => (
            <NavLink key={c.slug} to={`/katalog/${c.slug}`} className={active === c.slug ? "is-active" : undefined}>
              {c.name}
            </NavLink>
          ))}
        </div>
      </nav>
    </header>
  );
}

function AccountMenu({ active }: { active: boolean }) {
  const me = useMe();
  const logout = useLogout();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  if (!me.data) return null;
  const user = me.data;
  return (
    <div className="account" ref={ref}>
      <button
        type="button"
        className={"mainbar__link account__btn" + (active ? " is-active" : "")}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        Akun
      </button>
      {open && (
        <div className="account__menu" role="menu">
          <div className="account__who">
            <strong>{user.orgName}</strong>
            <span>{user.email}</span>
          </div>
          <Link role="menuitem" to="/akun" onClick={() => setOpen(false)}>
            Akun saya
          </Link>
          {user.role === "gudang" && (
            <Link role="menuitem" to="/gudang" onClick={() => setOpen(false)}>
              Panel gudang
            </Link>
          )}
          <Link role="menuitem" to="/riwayat" onClick={() => setOpen(false)}>
            Riwayat pesanan
          </Link>
          <button role="menuitem" type="button" onClick={() => logout.mutate()}>
            Keluar
          </button>
        </div>
      )}
    </div>
  );
}

function SiteFooter() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer__cols">
          <div className="footer__brand">
            <Link className="logo logo--sm" to="/">
              DentaStok
              <img src="/icons/logo-mark-sm.svg" width={6} height={12} alt="" />
            </Link>
            <p>Bahan habis pakai untuk laboratorium dan klinik gigi. Gudang dan pengiriman dari Medan.</p>
          </div>
          <div className="footer__col">
            <h3>Belanja</h3>
            <Link to="/katalog">Katalog bahan</Link>
            <Link to="/riwayat">Pesan ulang</Link>
            <Link to="/riwayat">Riwayat pesanan</Link>
          </div>
          <div className="footer__col">
            <h3>Bantuan</h3>
            <Link to="/bantuan#cara-pemesanan">Cara pemesanan</Link>
            <Link to="/bantuan#pengiriman">Pengiriman dan zona ongkir</Link>
            <Link to="/bantuan#pembayaran">Faktur dan pembayaran</Link>
          </div>
          <div className="footer__col">
            <h3>Hubungi</h3>
            <span>WhatsApp 0812 3456 7890</span>
            <span>Senin sampai Sabtu</span>
            <span>08.00 sampai 17.00 WIB</span>
          </div>
        </div>
        <div className="footer__bottom">
          <span>© 2026 DentaStok, Medan</span>
          <span>Virtual account, QRIS, dan tempo untuk lab langganan</span>
        </div>
      </div>
    </footer>
  );
}
