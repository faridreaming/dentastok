import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { Layout } from "../components/Layout";
import { useToast } from "../components/Toast";
import { Icon, LoadState, ProductPhoto } from "../components/ui";
import { api, type Order } from "../lib/api";
import { paymentLabel, rupiah } from "../lib/format";
import { useMe } from "../lib/hooks";
import { CancelDialog, cancelledText } from "./Riwayat/CancelDialog";
import { Pop } from "../components/Motion";

/** Jam (WIB) pesanan dibuat; pesanan sebelum 14.00 dikirim hari itu juga. */
const hourWIB = (iso: string) =>
  Number(new Date(iso).toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Jakarta" }));

/** "Kurir instan dalam kota" + "Tiba hari ini, 17.00 sampai 20.00" menjadi satu kalimat. */
const shippingText = (s: Order["shipping"]) => (s.eta ? `${s.name}, ${s.eta.charAt(0).toLowerCase()}${s.eta.slice(1)}` : s.name);

/** Kalimat status di bawah judul. */
function statusText(o: Order) {
  if (o.status === "dibatalkan") {
    const refund =
      o.payment.method === "tempo" ? "Tagihan tempo ikut dibatalkan." : `Dana dikembalikan ke ${paymentLabel(o.payment).replace(/^Virtual account/, "virtual account")}.`;
    return `${cancelledText(o)}. Stok sudah dikembalikan ke gudang. ${refund}`;
  }
  if (o.status === "dikirim") return "Pesanan sudah dikirim dari gudang Medan.";
  if (o.status === "selesai") return "Pesanan sudah diterima.";
  return hourWIB(o.paidAt ?? o.createdAt) < 14
    ? "Pesanan sedang dikemas di gudang Medan dan dikirim hari ini."
    : "Pesanan sedang dikemas di gudang Medan dan dikirim besok pagi.";
}

export function PembayaranBerhasil() {
  const { orderId = "" } = useParams();
  const me = useMe();
  const toast = useToast();
  const [cancelOpen, setCancelOpen] = useState(false);
  const q = useQuery({
    queryKey: ["orders", "detail", orderId],
    queryFn: () => api.get<{ order: Order }>(`/orders/${encodeURIComponent(orderId)}`).then((d) => d.order),
  });
  const o = q.data;
  const shown = o?.items.slice(0, 4) ?? [];
  const cancelled = o?.status === "dibatalkan";

  return (
    <Layout page="pembayaran-berhasil" title="Pembayaran berhasil">
      <main className="wrap page done">
        <ol className="steps" aria-label="Langkah checkout">
          <li className="steps__item">
            <span className="steps__dot">
              <Icon name="check-white" size={14} />
            </span>
            <span className="steps__label">
              Keranjang<span className="sr-only">, selesai</span>
            </span>
          </li>
          <li className="steps__line" aria-hidden="true" />
          <li className="steps__item">
            <span className="steps__dot">
              <Icon name="check-white" size={14} />
            </span>
            <span className="steps__label">
              Checkout<span className="sr-only">, selesai</span>
            </span>
          </li>
          <li className="steps__line" aria-hidden="true" />
          <li className="steps__item is-current" aria-current="step">
            <span className="steps__dot">
              <Icon name="check-white" size={14} />
            </span>
            <span className="steps__label">Selesai</span>
          </li>
        </ol>

        {!o ? (
          <div className="receipt">
            <LoadState error={q.error} label="Memuat pesanan" />
          </div>
        ) : (
          <section className="panel receipt" aria-labelledby="berhasil">
            <div className="receipt__head">
              {cancelled ? (
                <span className="receipt__badge receipt__badge--cancel">
                  <Icon name="info" size={26} />
                </span>
              ) : (
                <Pop className="receipt__badge">
                  <Icon name="check-green-2" size={28} />
                </Pop>
              )}
              <h1 id="berhasil" tabIndex={-1} data-order-focus={o.id}>
                {cancelled ? "Pesanan dibatalkan" : "Pembayaran berhasil"}
              </h1>
              <p>{cancelled ? statusText(o) : `Terima kasih, ${me.data?.orgName ?? o.recipientName}. ${statusText(o)}`}</p>
            </div>

            <dl className="receipt__rows">
              <div>
                <dt>Nomor pesanan</dt>
                <dd className="mono">{o.invoiceNo}</dd>
              </div>
              <div>
                <dt>{cancelled && o.payment.method !== "tempo" ? "Dana dikembalikan" : "Total dibayar"}</dt>
                <dd>{rupiah(o.total)}</dd>
              </div>
              <div>
                <dt>Metode pembayaran</dt>
                <dd>{paymentLabel(o.payment)}</dd>
              </div>
              <div>
                <dt>Pengiriman</dt>
                <dd>{shippingText(o.shipping)}</dd>
              </div>
              <div>
                <dt>Faktur</dt>
                <dd>
                  {me.data ? `Dikirim ke ${me.data.email}` : "Dikirim ke email lab"}
                  <a className="receipt__invoice" href={`/api/orders/${o.id}/faktur`} target="_blank" rel="noopener">
                    Lihat faktur<span className="sr-only"> {o.invoiceNo} (tab baru)</span>
                  </a>
                </dd>
              </div>
            </dl>

            <div className="receipt__items">
              <div className="receipt__photos">
                {shown.map((i) => (
                  <ProductPhoto key={i.productId} photo={i.photo} alt={i.shortName} />
                ))}
                {o.items.length > shown.length && (
                  <span className="receipt__more" aria-hidden="true">
                    +{o.items.length - shown.length}
                  </span>
                )}
              </div>
              <p>{o.items.map((i) => `${i.shortName} (${i.qty})`).join(", ")}</p>
            </div>

            <div className="receipt__actions">
              <button className="receipt__save" type="button" onClick={() => toast("Pesanan disimpan sebagai daftar rutin")}>
                Simpan sebagai daftar rutin
              </button>
              <Link className="btn btn--secondary receipt__btn" to="/">
                Kembali belanja
              </Link>
              <Link className="btn btn--primary receipt__btn" to="/riwayat">
                Lihat riwayat pesanan
                <Icon name="arrow-white" />
              </Link>
            </div>
          </section>
        )}

        {o?.status === "diproses" && (
          <p className="receipt__cancel">
            Salah pesan? Pesanan masih bisa{" "}
            <button type="button" onClick={() => setCancelOpen(true)} aria-haspopup="dialog">
              dibatalkan
            </button>{" "}
            selama belum dikirim dari gudang.
          </p>
        )}
        {o && <CancelDialog order={o} open={cancelOpen} onClose={() => setCancelOpen(false)} />}
      </main>
    </Layout>
  );
}
