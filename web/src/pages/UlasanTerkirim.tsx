import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { Layout } from "../components/Layout";
import { Icon, LoadState } from "../components/ui";
import { api, type Review } from "../lib/api";
import { dateShort } from "../lib/format";
import { Pop } from "../components/Motion";

const STAR_XS = "M7.5 0L9.48378 4.76957L14.6329 5.18237L10.7098 8.54293L11.9084 13.5676L7.5 10.875L3.09161 13.5676L4.29018 8.54293L0.367076 5.18237L5.51622 4.76957L7.5 0Z";

/** Inisial nama: kata pertama dan terakhir, mis. "Lab Gigi Sejahtera" menjadi "LS". */
function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "?";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase();
}

/** Lima bintang kecil (87 x 15), sama dengan ikon bintang-5-sm, terisi sesuai rating. */
function Stars({ rating }: { rating: number }) {
  return (
    <svg
      className="review-card__stars"
      viewBox="0 0 87 15"
      width="87"
      height="15"
      role="img"
      aria-label={`Rating ${rating} dari 5`}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={STAR_XS} transform={`translate(${i * 18} 0)`} fill={i < rating ? "var(--ink)" : "var(--line-strong)"} />
      ))}
    </svg>
  );
}

export function UlasanTerkirim() {
  const { reviewId = "" } = useParams();
  const review = useQuery({
    queryKey: ["review", reviewId],
    queryFn: () => api.get<{ review: Review }>(`/reviews/${encodeURIComponent(reviewId)}`).then((d) => d.review),
  });
  const r = review.data;
  const waiting = r?.status === "menunggu";

  return (
    <Layout page="ulasan-terkirim" title="Ulasan terkirim" activeLink="riwayat">
      <main className="wrap page sent">
        <nav className="crumbs" aria-label="Jejak navigasi">
          <ol>
            <li>
              <Link to="/riwayat">Riwayat pesanan</Link>
            </li>
            {r && <li className="mono">{r.invoiceNo}</li>}
            <li aria-current="page">Ulasan terkirim</li>
          </ol>
        </nav>

        {!r && (
          <div className="sent__panel">
            <LoadState error={review.error} label="Memuat ulasan" />
          </div>
        )}

        {r && (
          <section className="panel sent__panel" aria-labelledby="judul-terkirim">
            <div className="sent__top">
              <Pop className="sent__mark">
                <img src="/icons/check-green-2.svg" width={28} height={28} alt="" />
              </Pop>
              <h1 className="sent__title" id="judul-terkirim">
                Ulasan terkirim
              </h1>
              <p className="sent__lead">
                Terima kasih, {r.author}.{" "}
                {waiting
                  ? "Ulasan dan fotonya tampil di halaman produk setelah diperiksa tim DentaStok."
                  : "Ulasan dan fotonya sudah tampil di halaman produk."}
              </p>
              <p className="sent__wait" role="status">
                {waiting ? (
                  <>
                    <img src="/icons/clock-2.svg" width={16} height={16} alt="" />
                    Sedang diperiksa, biasanya kurang dari 1 jam
                  </>
                ) : (
                  <>
                    <img src="/icons/check-green.svg" width={16} height={16} alt="" />
                    Sudah diperiksa dan tampil
                  </>
                )}
              </p>
            </div>

            <div className="sent__preview">
              <h2 className="sent__preview-label">Tampilan di halaman produk</h2>
              <article className="review-card">
                <div className="review-card__head">
                  <span className="review-card__avatar" aria-hidden="true">
                    {initials(r.author)}
                  </span>
                  <div className="review-card__who">
                    <p className="review-card__name">
                      <strong>{r.author}</strong>
                      <span className="review-card__verified">
                        <img src="/icons/check-green-xs.svg" width={12} height={12} alt="" />
                        Pembeli terverifikasi
                      </span>
                    </p>
                    <p className="review-card__meta">
                      <Stars rating={r.rating} />
                      {dateShort(r.createdAt)}, {r.product.shortName}
                    </p>
                  </div>
                </div>
                {r.body && <p className="review-card__text">{r.body}</p>}
                {r.photos.length > 0 && (
                  <div className="review-card__photos">
                    {r.photos.map((src, i) => (
                      <div className="foto" key={src}>
                        <img
                          src={src}
                          alt={`Foto ulasan ${i + 1}, ${r.product.shortName}`}
                          style={{ inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      </div>
                    ))}
                  </div>
                )}
                {r.tags.length > 0 && (
                  <ul className="review-card__tags">
                    {r.tags.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                )}
              </article>
            </div>

            <div className="sent__actions">
              <p>
                {r.remainingInOrder > 0
                  ? `${r.remainingInOrder} produk lain di pesanan ini belum diulas.`
                  : "Semua produk di pesanan ini sudah diulas."}
              </p>
              <Link className="btn btn--secondary" to={`/produk/${encodeURIComponent(r.product.code)}`}>
                Lihat produk
              </Link>
              {r.remainingInOrder > 0 ? (
                <Link className="btn btn--primary" to={`/ulasan/${r.orderId}`}>
                  Ulas produk berikutnya
                  <Icon name="arrow-white" />
                </Link>
              ) : (
                <Link className="btn btn--primary" to="/riwayat">
                  Kembali ke riwayat
                  <Icon name="arrow-white" />
                </Link>
              )}
            </div>
          </section>
        )}
      </main>
    </Layout>
  );
}
