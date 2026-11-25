import { useMutation, type UseQueryResult } from "@tanstack/react-query";
import { useToast } from "../../components/Toast";
import { LoadState } from "../../components/ui";
import { api } from "../../lib/api";
import { dateShort } from "../../lib/format";
import { useRefreshAll, type AdminReview } from "./shared";

export function ReviewsTab({ query }: { query: UseQueryResult<{ reviews: AdminReview[] }> }) {
  const toast = useToast();
  const refresh = useRefreshAll();
  const set = useMutation({
    mutationFn: (v: { review: AdminReview; status: "tampil" | "menunggu" }) => api.patch(`/admin/reviews/${v.review.id}`, { status: v.status }),
    onSuccess: async (_d, v) => {
      toast(v.status === "tampil" ? `Ulasan ${v.review.author} ditampilkan` : `Ulasan ${v.review.author} disembunyikan`);
      await refresh();
    },
    onError: (err) => toast(err.message),
  });
  const busyId = set.isPending ? set.variables?.review.id : undefined;

  if (query.isPending || query.error) return <LoadState error={query.error} label="Memuat ulasan" />;
  const list = query.data.reviews;
  const pending = list.filter((r) => r.status === "menunggu").length;

  if (list.length === 0) {
    return (
      <div className="panel gd-empty">
        <strong>Belum ada ulasan</strong>
        <span>Ulasan dari lab muncul di sini setelah pesanan diterima.</span>
      </div>
    );
  }

  return (
    <div className="gd-stack">
      <p className="gd-toolbar__note">
        {pending > 0 ? `${pending} ulasan menunggu ditampilkan. ` : "Semua ulasan sudah ditinjau. "}
        Ulasan yang ditampilkan muncul di halaman produk.
      </p>
      <ul className="gd-reviews">
        {list.map((r) => (
          <li key={r.id} className={"panel gd-review" + (r.status === "menunggu" ? " is-pending" : "")}>
            <div className="gd-review__head">
              <div className="gd-review__who">
                <span className="gd-review__product">
                  <span className="mono">{r.productCode}</span>
                  <strong>{r.productName}</strong>
                </span>
                <span className="gd-sub">
                  {r.author}, {dateShort(r.createdAt)}
                </span>
              </div>
              <span className={"status " + (r.status === "tampil" ? "status--selesai" : "status--diproses")}>
                {r.status === "tampil" ? "Tampil" : "Menunggu"}
              </span>
            </div>
            <div className="gd-review__body">
              <span className="gd-stars" role="img" aria-label={`${r.rating} dari 5 bintang`}>
                {[1, 2, 3, 4, 5].map((i) => (
                  <img key={i} src="/icons/star.svg" width={15} height={15} alt="" className={i <= r.rating ? undefined : "is-off"} />
                ))}
              </span>
              <p>{r.body}</p>
              {r.photos.length > 0 && (
                <div className="gd-photos">
                  {r.photos.map((src, i) => (
                    <a key={src} href={src} target="_blank" rel="noreferrer" className="foto">
                      <img src={src} alt={`Foto ${i + 1} dari ulasan ${r.author}`} loading="lazy" />
                    </a>
                  ))}
                </div>
              )}
            </div>
            <div className="gd-review__foot">
              {r.status === "menunggu" ? (
                <button
                  type="button"
                  className="btn btn--sm btn--primary"
                  disabled={busyId === r.id}
                  aria-busy={busyId === r.id}
                  onClick={() => set.mutate({ review: r, status: "tampil" })}
                >
                  Tampilkan
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn--sm btn--secondary"
                  disabled={busyId === r.id}
                  aria-busy={busyId === r.id}
                  onClick={() => set.mutate({ review: r, status: "menunggu" })}
                >
                  Sembunyikan
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
