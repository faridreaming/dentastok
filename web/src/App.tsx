import { useEffect, type ReactNode } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router";
import { Layout } from "./components/Layout";
import { LoadState } from "./components/ui";
import { useMe } from "./lib/hooks";
import { Akun } from "./pages/Akun";
import { Bantuan } from "./pages/Bantuan";
import { Beranda } from "./pages/Beranda";
import { Checkout } from "./pages/Checkout";
import { Daftar } from "./pages/Daftar";
import { Gudang } from "./pages/Gudang";
import { Katalog } from "./pages/Katalog";
import { Keranjang } from "./pages/Keranjang";
import { Masuk } from "./pages/Masuk";
import { PembayaranBerhasil } from "./pages/PembayaranBerhasil";
import { Produk } from "./pages/Produk";
import { Riwayat } from "./pages/Riwayat";
import { Ulasan } from "./pages/Ulasan";
import { UlasanTerkirim } from "./pages/UlasanTerkirim";

/** Halaman yang butuh login. Bila belum masuk, arahkan ke /masuk lalu kembali ke sini. */
function RequireAuth({ children, role }: { children: ReactNode; role?: "gudang" }) {
  const me = useMe();
  const loc = useLocation();
  if (me.isPending) {
    return (
      <main className="wrap page">
        <LoadState label="Memeriksa akun" />
      </main>
    );
  }
  if (!me.data) return <Navigate to={`/masuk?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (role && me.data.role !== role) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function NotFound() {
  return (
    <Layout page="notfound" title="Halaman tidak ditemukan">
      <main className="wrap page" style={{ minHeight: "50vh" }}>
        <h1 className="section__title">Halaman tidak ditemukan</h1>
        <p className="section__sub" style={{ marginTop: 8 }}>
          Alamatnya mungkin salah ketik. <Link className="link-underline" to="/">Kembali ke beranda</Link>
        </p>
      </main>
    </Layout>
  );
}

export function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Beranda />} />
        <Route path="/katalog" element={<Katalog />} />
        <Route path="/katalog/:slug" element={<Katalog />} />
        <Route path="/produk/:code" element={<Produk />} />
        <Route path="/masuk" element={<Masuk />} />
        <Route path="/daftar" element={<Daftar />} />
        <Route path="/bantuan" element={<Bantuan />} />
        <Route path="/keranjang" element={<RequireAuth><Keranjang /></RequireAuth>} />
        <Route path="/checkout" element={<RequireAuth><Checkout /></RequireAuth>} />
        <Route path="/pembayaran/:orderId" element={<RequireAuth><PembayaranBerhasil /></RequireAuth>} />
        <Route path="/riwayat" element={<RequireAuth><Riwayat /></RequireAuth>} />
        <Route path="/ulasan/:orderId" element={<RequireAuth><Ulasan /></RequireAuth>} />
        <Route path="/ulasan/terkirim/:reviewId" element={<RequireAuth><UlasanTerkirim /></RequireAuth>} />
        <Route path="/akun" element={<RequireAuth><Akun /></RequireAuth>} />
        <Route path="/gudang" element={<RequireAuth role="gudang"><Gudang /></RequireAuth>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}
