import { useQuery } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { Layout } from "../components/Layout";
import { Icon, LoadState, StockStatus } from "../components/ui";
import { api, type ShippingMethod } from "../lib/api";
import { rupiah } from "../lib/format";

const SECTIONS = [
  { id: "cara-pemesanan", label: "Cara pemesanan" },
  { id: "pengiriman", label: "Pengiriman dan zona ongkir" },
  { id: "pembayaran", label: "Faktur dan pembayaran" },
];

/** Zona yang cocok untuk tiap metode kirim (mengikuti nama metode di gudang). */
const SHIP_ZONES: Record<string, string> = {
  instan: "Zona 1, dalam kota Medan",
  reguler: "Zona 1 dan 2, Medan dan sekitarnya",
  luar: "Zona 3, luar Medan",
};

const ZONES = [
  { zone: "Zona 1", areas: "Medan Kota, Medan Baru, Medan Johor" },
  { zone: "Zona 2", areas: "Deli Serdang, Binjai" },
  { zone: "Zona 3", areas: "Luar Medan dan luar Sumatera Utara" },
];

export function Bantuan() {
  const { hash } = useLocation();
  const shipping = useQuery({
    queryKey: ["shipping-methods"],
    queryFn: () => api.get<{ methods: ShippingMethod[] }>("/shipping-methods").then((d) => d.methods),
    staleTime: 5 * 60_000,
  });

  // Gulir ke bagian yang diminta (#pengiriman, dst.), juga setelah tabel ongkir selesai dimuat.
  const loaded = shipping.isSuccess;
  useEffect(() => {
    if (!hash) return;
    const t = window.setTimeout(() => document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: "start" }), 0);
    return () => window.clearTimeout(t);
  }, [hash, loaded]);

  return (
    <Layout page="bantuan" title="Bantuan">
      <main className="wrap page help">
        <div className="help__head">
          <h1 className="help__title">Bantuan</h1>
          <p className="help__lead">Cara memesan, pengiriman dari gudang Medan, dan pembayaran untuk lab dan klinik gigi.</p>
        </div>

        <div className="help__body">
          <nav className="panel help__nav" aria-label="Isi halaman bantuan">
            <p className="help__nav-title">Di halaman ini</p>
            {SECTIONS.map((s) => (
              <Link key={s.id} to={`#${s.id}`} className={hash === `#${s.id}` ? "is-active" : undefined} aria-current={hash === `#${s.id}` ? "location" : undefined}>
                {s.label}
              </Link>
            ))}
            <div className="help__contact">
              <strong>Masih bingung?</strong>
              <span>WhatsApp 0812 3456 7890</span>
              <span>Senin sampai Sabtu, 08.00 sampai 17.00 WIB</span>
            </div>
          </nav>

          <div className="help__content">
            {/* ---------- Cara pemesanan ---------- */}
            <section className="panel help-sec" id="cara-pemesanan" aria-labelledby="cara-pemesanan-title">
              <div className="help-sec__head">
                <h2 id="cara-pemesanan-title">Cara pemesanan</h2>
                <p>Lima langkah dari katalog sampai bahan tiba di lab.</p>
              </div>
              <ol className="help-steps">
                <Step n={1} title="Masuk dengan akun lab">
                  Satu akun untuk satu lab atau klinik. Belum punya? <Link className="help-link" to="/daftar">Daftarkan lab Anda</Link>, gratis dan cukup sekali.
                </Step>
                <Step n={2} title="Cari bahan dan cek stok gudang">
                  Buka <Link className="help-link" to="/katalog">katalog</Link> atau ketik kode produk di kolom cari. Jumlah stok diambil langsung dari gudang Medan, bukan perkiraan.
                  <span className="help-legend" aria-label="Arti meter stok">
                    <StockStatus stock={24} restockDate={null} />
                    <StockStatus stock={4} restockDate={null} />
                    <StockStatus stock={0} restockDate={null} />
                  </span>
                  Stok habis? Tekan Kabari saat tersedia, kami kirim pesan WhatsApp begitu barang masuk.
                </Step>
                <Step n={3} title="Masukkan ke keranjang">
                  Jumlah di keranjang dibatasi stok yang ada. Lab langganan langsung melihat potongan harga di ringkasan.
                </Step>
                <Step n={4} title="Checkout dan bayar">
                  Isi penerima dan alamat, pilih metode kirim dan pembayaran. Stok dikunci untuk pesanan Anda begitu pembayaran berhasil.
                </Step>
                <Step n={5} title="Lacak, pesan ulang, dan beri ulasan">
                  Status dan nomor resi ada di <Link className="help-link" to="/riwayat">Riwayat pesanan</Link>. Dari sana bahan yang sama bisa dipesan ulang dengan satu klik.
                </Step>
              </ol>
              <p className="help-note">
                <Icon name="clock" size={18} />
                Pesanan yang dibayar sebelum 14.00 WIB dikirim hari ini untuk zona Medan. Setelah jam itu, dikirim hari kerja berikutnya.
              </p>
            </section>

            {/* ---------- Pengiriman ---------- */}
            <section className="panel help-sec" id="pengiriman" aria-labelledby="pengiriman-title">
              <div className="help-sec__head">
                <h2 id="pengiriman-title">Pengiriman dan zona ongkir</h2>
                <p>Semua pesanan dikemas dan dikirim dari gudang Medan, Senin sampai Sabtu.</p>
              </div>

              {shipping.isPending || shipping.error ? (
                <div className="help-sec__pad">
                  <LoadState error={shipping.error} label="Memuat metode pengiriman" />
                </div>
              ) : (
                <div className="help-table" role="table" aria-label="Metode pengiriman dan ongkos kirim">
                  <div className="help-table__head" role="row">
                    <span role="columnheader">Metode</span>
                    <span role="columnheader">Cocok untuk</span>
                    <span role="columnheader">Perkiraan tiba</span>
                    <span role="columnheader" className="r">
                      Ongkir
                    </span>
                  </div>
                  {shipping.data.map((m) => (
                    <div className="help-table__row" role="row" key={m.code}>
                      <span role="cell" className="help-table__name">
                        <Icon name="truck-ink" size={18} />
                        <strong>{m.name}</strong>
                      </span>
                      <span role="cell" className="help-table__muted">
                        {SHIP_ZONES[m.code] ?? "Semua zona"}
                      </span>
                      <span role="cell">{m.eta}</span>
                      <span role="cell" className="r help-table__cost">
                        {rupiah(m.cost)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="help-sec__pad help-zones">
                <h3>Zona ongkir</h3>
                <ul>
                  {ZONES.map((z) => (
                    <li key={z.zone}>
                      <span className="mono">{z.zone}</span>
                      <span>{z.areas}</span>
                    </li>
                  ))}
                </ul>
                <p className="help-sec__text">
                  Zona dipilih saat mendaftar dan bisa diganti di halaman checkout. Ongkir dihitung sekali per pesanan, berapa pun jumlah barangnya.
                  Nomor resi muncul di Riwayat pesanan begitu paket diserahkan ke kurir. Kurir instan tidak memakai resi, statusnya tetap terlihat di
                  sana.
                </p>
              </div>
            </section>

            {/* ---------- Pembayaran ---------- */}
            <section className="panel help-sec" id="pembayaran" aria-labelledby="pembayaran-title">
              <div className="help-sec__head">
                <h2 id="pembayaran-title">Faktur dan pembayaran</h2>
                <p>Pembayaran dikonfirmasi otomatis, tanpa unggah bukti transfer.</p>
              </div>
              <ul className="help-pay">
                <li>
                  <strong>Virtual account</strong>
                  <span>Bayar lewat ATM, mobile banking, atau internet banking. Konfirmasi otomatis.</span>
                  <span className="help-banks">
                    <span>BCA</span>
                    <span>BNI</span>
                    <span>BRI</span>
                    <span>Mandiri</span>
                  </span>
                </li>
                <li>
                  <strong>QRIS</strong>
                  <span>Pindai kode QR dari aplikasi bank atau dompet digital mana pun.</span>
                </li>
                <li>
                  <strong>Tempo 14 hari</strong>
                  <span>Khusus lab langganan. Barang dikirim dulu, faktur dibayar paling lambat 14 hari setelah pesanan.</span>
                </li>
              </ul>
              <div className="help-sec__pad">
                <ul className="help-facts">
                  <li>
                    <Icon name="doc" size={18} />
                    <span>
                      <strong>Faktur otomatis.</strong> Faktur dibuat setelah pembayaran berhasil, dikirim ke email lab, dan bisa diunduh kapan saja dari{" "}
                      <Link className="help-link" to="/riwayat">
                        Riwayat pesanan
                      </Link>{" "}
                      untuk pembukuan bulanan.
                    </span>
                  </li>
                  <li>
                    <Icon name="repeat" size={18} className="help-ink" />
                    <span>
                      <strong>Harga langganan.</strong> Aktif otomatis setelah lab Anda memesan tiga kali. Potongan langsung terlihat di keranjang, dan
                      pilihan tempo 14 hari terbuka.
                    </span>
                  </li>
                </ul>
              </div>
            </section>
          </div>
        </div>
      </main>
    </Layout>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li>
      <span className="help-steps__num" aria-hidden="true">
        {n}
      </span>
      <div className="help-steps__text">
        <strong>{title}</strong>
        <div className="help-steps__desc">{children}</div>
      </div>
    </li>
  );
}
