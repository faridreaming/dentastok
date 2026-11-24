import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { Layout } from "../components/Layout";
import { useToast } from "../components/Toast";
import { Icon, LoadState, ProductPhoto } from "../components/ui";
import { api, type Order, type OrderItem, type ProductDetail, type Review } from "../lib/api";
import { dateShort } from "../lib/format";

const MAX_PHOTOS = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];
const RATING_TEXT = ["", "Sangat kecewa", "Kurang puas", "Cukup", "Puas", "Sangat puas"];
const RATING_SR = ["", "sangat kecewa", "kurang puas", "cukup", "puas", "sangat puas"];
const TAGS: [string, string][] = [
  ["deskripsi", "Sesuai deskripsi"],
  ["kemasan", "Kemasan aman"],
  ["waktu", "Tiba tepat waktu"],
  ["harga", "Harga sepadan"],
];
const STAR_PATH =
  "M15 0L18.9676 9.53913L29.2658 10.3647L21.4196 17.0859L23.8168 27.1353L15 21.75L6.18322 27.1353L8.58037 17.0859L0.734152 10.3647L11.0324 9.53913L15 0Z";

export function Ulasan() {
  const { orderId = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const order = useQuery({
    queryKey: ["orders", "detail", orderId],
    queryFn: () => api.get<{ order: Order }>(`/orders/${encodeURIComponent(orderId)}`).then((d) => d.order),
  });
  const o = order.data;

  const wanted = Number(params.get("produk")) || 0;
  const pending = o?.items.filter((i) => i.reviewId === null) ?? [];
  const current = pending.find((i) => i.productId === wanted) ?? pending[0] ?? null;
  const [ready, setReady] = useState(false);

  return (
    <Layout page="ulasan" title="Tulis ulasan" activeLink="riwayat">
      <main className="wrap page review-page">
        <nav className="crumbs" aria-label="Jejak navigasi">
          <ol>
            <li>
              <Link to="/riwayat">Riwayat pesanan</Link>
            </li>
            {o && <li className="mono">{o.invoiceNo}</li>}
            <li aria-current="page">Tulis ulasan</li>
          </ol>
        </nav>

        <div className="review-page__head">
          <h1 className="review-page__title">Tulis ulasan</h1>
          {o && (
            <p className="review-page__lead">
              Pesanan {dateShort(o.createdAt)}
              {o.deliveredAt ? `, diterima ${dateShort(o.deliveredAt)}` : ""}. Ulasan Anda membantu lab lain memilih bahan.
            </p>
          )}
        </div>

        {!o && <LoadState error={order.error} label="Memuat pesanan" />}

        {o && o.status !== "selesai" && (
          <div className="panel review-guard" role="status">
            <h2>Pesanan belum diterima</h2>
            <p>
              Ulasan bisa ditulis setelah pesanan {o.invoiceNo} tiba dan diterima. Status saat ini:{" "}
              {o.status === "dibatalkan" ? "dibatalkan" : `sedang ${o.status}`}.
            </p>
            <Link className="btn btn--secondary" to="/riwayat">
              Kembali ke riwayat pesanan
            </Link>
          </div>
        )}

        {o && o.status === "selesai" && (
          <div className="review-layout">
            {current ? (
              <ReviewForm
                key={current.productId}
                order={o}
                item={current}
                onReadyChange={setReady}
              />
            ) : (
              <div className="panel review review-guard" role="status">
                <h2>Semua produk sudah diulas</h2>
                <p>Terima kasih. Setiap produk di pesanan {o.invoiceNo} sudah Anda ulas. Lihat ulasannya dari daftar produk di samping.</p>
                <Link className="btn btn--secondary" to="/riwayat">
                  Kembali ke riwayat pesanan
                </Link>
              </div>
            )}
            <OrderItemsAside
              order={o}
              current={current}
              ready={ready}
              onPick={(id) => setParams({ produk: String(id) }, { replace: true })}
            />
          </div>
        )}
      </main>
    </Layout>
  );
}

function OrderItemsAside({
  order: o,
  current,
  ready,
  onPick,
}: {
  order: Order;
  current: OrderItem | null;
  ready: boolean;
  onPick: (productId: number) => void;
}) {
  const total = o.items.length;
  const done = o.items.filter((i) => i.reviewId !== null).length;
  return (
    <aside className="panel order-items" aria-labelledby="produk-pesanan">
      <div className="order-items__head">
        <h2 id="produk-pesanan">Produk dalam pesanan ini</h2>
        <p>{done > 0 ? `${done} dari ${total} produk sudah diulas` : `${current ? 1 : 0} dari ${total} produk sedang diulas`}</p>
      </div>
      <ul className="order-items__list">
        {o.items.map((i) => {
          const isCurrent = current?.productId === i.productId;
          return (
            <li key={i.productId} className={isCurrent ? "is-current" : undefined} aria-current={isCurrent ? "true" : undefined}>
              <ProductPhoto photo={i.photo} alt={i.shortName} />
              <div className="order-items__text">
                {isCurrent || i.reviewId !== null ? (
                  <strong>{i.shortName}</strong>
                ) : (
                  <strong>
                    <button type="button" className="order-items__pick" onClick={() => onPick(i.productId)}>
                      {i.shortName}
                    </button>
                  </strong>
                )}
                {isCurrent ? (
                  <span className="pill pill--on">{ready ? "Siap dikirim" : "Sedang diulas"}</span>
                ) : i.reviewId !== null ? (
                  <Link className="pill pill--on order-items__done" to={`/ulasan/terkirim/${i.reviewId}`}>
                    <Icon name="check-green" size={12} />
                    Sudah diulas
                  </Link>
                ) : (
                  <span className="pill">Belum diulas</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="order-items__note">
        <Icon name="info-sm" />
        Ulasan bisa ditulis sampai 30 hari setelah pesanan diterima.
      </p>
    </aside>
  );
}

interface PickedPhoto {
  id: number;
  file: File;
  url: string;
}

let photoSeq = 0;

function ReviewForm({ order: o, item, onReadyChange }: { order: Order; item: OrderItem; onReadyChange: (ready: boolean) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const thumbsRef = useRef<HTMLDivElement>(null);

  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [body, setBody] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [drag, setDrag] = useState<"" | "zone" | "add">("");
  const [error, setError] = useState("");

  // Merek produk untuk baris keterangan (kode, merek, jumlah).
  const product = useQuery({
    queryKey: ["product", item.code, "ringkas"],
    queryFn: () => api.get<{ product: ProductDetail }>(`/products/${encodeURIComponent(item.code)}`).then((d) => d.product),
    staleTime: 5 * 60_000,
  });

  // Lepas object URL saat komponen dilepas.
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);

  const ready = rating > 0 && photos.length > 0;
  useEffect(() => onReadyChange(ready), [ready, onReadyChange]);

  const addFiles = (list: FileList | null | undefined) => {
    const files = Array.from(list ?? []);
    let wrongType = 0;
    let tooBig = 0;
    let full = 0;
    const next = [...photos];
    for (const f of files) {
      if (!TYPES.includes(f.type)) wrongType++;
      else if (f.size > MAX_BYTES) tooBig++;
      else if (next.length >= MAX_PHOTOS) full++;
      else next.push({ id: ++photoSeq, file: f, url: URL.createObjectURL(f) });
    }
    setPhotos(next);
    setError("");
    if (full) toast(`Maksimal ${MAX_PHOTOS} foto per ulasan`);
    else if (tooBig) toast("Foto lebih dari 5 MB tidak bisa diunggah");
    else if (wrongType) toast("Pilih file gambar JPG, PNG, atau WEBP");
  };

  const removePhoto = (index: number) => {
    const p = photos[index];
    if (p) URL.revokeObjectURL(p.url);
    const next = photos.filter((_, i) => i !== index);
    setPhotos(next);
    // Fokus pindah ke tombol hapus berikutnya, atau ke input foto bila sudah kosong.
    requestAnimationFrame(() => {
      const btns = thumbsRef.current?.querySelectorAll<HTMLButtonElement>(".thumb__remove");
      const target = btns && btns.length ? btns[Math.min(index, btns.length - 1)] : inputRef.current;
      target?.focus();
    });
  };

  const dragProps = (zone: "zone" | "add") => ({
    onDragEnter: (e: DragEvent) => {
      e.preventDefault();
      setDrag(zone);
    },
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      if (drag !== zone) setDrag(zone);
    },
    onDragLeave: () => setDrag(""),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setDrag("");
      addFiles(e.dataTransfer?.files);
    },
  });

  const submit = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append("orderId", String(o.id));
      fd.append("productId", String(item.productId));
      fd.append("rating", String(rating));
      fd.append("body", body.trim());
      tags.forEach((t) => fd.append("tags", t));
      photos.forEach((p) => fd.append("photos", p.file, p.file.name));
      return api.post<{ review: Review }>("/reviews", fd);
    },
    onSuccess: ({ review }) => {
      qc.setQueryData(["review", String(review.id)], review);
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["product", item.code] });
      navigate(`/ulasan/terkirim/${review.id}`);
    },
    onError: (err) => setError(err.message),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready || submit.isPending) return;
    setError("");
    submit.mutate();
  };

  const shownStars = hover || rating;
  const brand = product.data?.brand;

  return (
    <form className="panel review" id="form-ulasan" onSubmit={onSubmit} noValidate aria-busy={submit.isPending || undefined}>
      <div className="review__product">
        <ProductPhoto photo={item.photo} alt={item.shortName} />
        <div className="review__product-text">
          <h2>{item.shortName}</h2>
          <p>
            <span className="mono">{item.code}</span>
            <span className="dot"></span>
            <span>
              {brand ? `${brand}, ` : ""}
              {item.qty} {item.unit}
            </span>
          </p>
        </div>
      </div>

      <fieldset className="field rate">
        <legend className="field__title">Rating</legend>
        <div className="rate__row">
          <div className="stars" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Fragment key={n}>
                <input
                  className="sr-only"
                  type="radio"
                  name="rating"
                  id={`rating-${n}`}
                  value={n}
                  checked={rating === n}
                  onChange={() => setRating(n)}
                />
                <label htmlFor={`rating-${n}`} className={n <= shownStars ? "is-on" : undefined} onMouseEnter={() => setHover(n)}>
                  <svg viewBox="0 0 30 30" width="30" height="30" aria-hidden="true">
                    <path d={STAR_PATH} />
                  </svg>
                  <span className="sr-only">
                    {n} bintang, {RATING_SR[n]}
                  </span>
                </label>
              </Fragment>
            ))}
          </div>
          <p className={"rate__hint" + (rating ? " is-set" : "")} aria-live="polite">
            {rating ? RATING_TEXT[rating] : "Pilih 1 sampai 5 bintang"}
          </p>
        </div>
      </fieldset>

      <div className="field photos">
        <div className="photos__head">
          <div className="photos__label">
            <label className="field__title" htmlFor="foto">
              Foto produk
            </label>
            <span className="tag-wajib">Wajib</span>
          </div>
          <p className="photos__count" aria-live="polite">
            {photos.length} dari {MAX_PHOTOS} foto
          </p>
        </div>
        <p className="field__desc" id="foto-desc">
          Foto hasil cor, warna, atau kemasan saat tiba. Minimal 1 foto, JPG, PNG, atau WEBP, maksimal 5 MB per foto.
        </p>
        <input
          ref={inputRef}
          className="sr-only photos__input"
          type="file"
          id="foto"
          name="photos"
          accept={TYPES.join(",")}
          multiple
          aria-describedby="foto-desc"
          onChange={(e) => {
            addFiles(e.currentTarget.files);
            e.currentTarget.value = "";
          }}
        />
        <label className={"dropzone" + (drag === "zone" ? " is-drag" : "")} htmlFor="foto" hidden={photos.length > 0} {...dragProps("zone")}>
          <img src="/icons/camera-lg.svg" width={30} height={30} alt="" />
          <strong>Tarik foto ke sini atau pilih dari perangkat</strong>
          <span>Dari ponsel, Anda bisa langsung memotret produknya.</span>
          <span className="btn btn--secondary dropzone__btn">
            <Icon name="image" />
            Pilih foto
          </span>
        </label>
        <div className="thumbs" ref={thumbsRef} hidden={photos.length === 0}>
          {photos.map((p, i) => (
            <div className="thumb" key={p.id}>
              <div className="thumb__img">
                <img className="is-cover" src={p.url} alt={`Foto ulasan ${i + 1}, ${p.file.name}`} />
                <button type="button" className="thumb__remove" aria-label={`Hapus foto ${p.file.name}`} onClick={() => removePhoto(i)}>
                  <img src="/icons/x-white.svg" width={14} height={14} alt="" />
                </button>
              </div>
              <p className="thumb__name mono" title={p.file.name}>
                {p.file.name}
              </p>
            </div>
          ))}
          <label
            className={"thumbs__add" + (drag === "add" ? " is-drag" : "")}
            htmlFor="foto"
            hidden={photos.length >= MAX_PHOTOS}
            {...dragProps("add")}
          >
            <img src="/icons/plus-lg.svg" width={22} height={22} alt="" />
            Tambah foto
          </label>
        </div>
      </div>

      <div className="field story">
        <label className="field__title" htmlFor="isi">
          Ceritakan hasilnya di lab
        </label>
        <div className="textbox">
          <textarea
            id="isi"
            name="body"
            maxLength={500}
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Contoh: hasil model keras dan halus, tidak ada gelembung, ember tertutup rapat saat tiba."
            aria-describedby="isi-count"
          />
          <span className="textbox__count mono" id="isi-count">
            {body.length}/500
          </span>
        </div>
        <fieldset className="chips">
          <legend>Yang sesuai (opsional)</legend>
          <div className="chips__list">
            {TAGS.map(([id, label]) => (
              <Fragment key={id}>
                <input
                  className="sr-only"
                  type="checkbox"
                  name="tags"
                  id={`label-${id}`}
                  value={label}
                  checked={tags.includes(label)}
                  onChange={(e) => setTags((t) => (e.target.checked ? [...t, label] : t.filter((x) => x !== label)))}
                />
                <label htmlFor={`label-${id}`}>
                  <img src="/icons/check-green-3.svg" width={14} height={14} alt="" />
                  {label}
                </label>
              </Fragment>
            ))}
          </div>
        </fieldset>
      </div>

      {error && (
        <div className="review__error">
          <p className="form-error" role="alert">
            {error}
          </p>
        </div>
      )}

      <div className="submitbar">
        <p className="submitbar__msg" aria-live="polite">
          <img src={ready ? "/icons/check-green-lg.svg" : "/icons/info.svg"} width={18} height={18} alt="" />
          <span>
            {ready ? "Siap dikirim. Ulasan tampil di halaman produk setelah diperiksa." : "Tambahkan rating dan minimal 1 foto untuk mengirim ulasan."}
          </span>
        </p>
        <button className="btn submitbar__btn" type="submit" disabled={!ready || submit.isPending} aria-busy={submit.isPending || undefined}>
          {submit.isPending ? "Mengirim..." : "Kirim ulasan"}
        </button>
      </div>
    </form>
  );
}
