import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent, type PointerEvent } from "react";
import { ProductPhoto } from "../../components/ui";
import { api, type Photo } from "../../lib/api";

/**
 * Field foto dengan pemilih crop, dipakai form produk dan kategori.
 * Sumber foto: unggah file (klik atau seret), foto bawaan (GET /admin/photos), atau foto yang sudah ada.
 * Crop: zoom 1x sampai 3x dan titik fokus (x, y) dari 0 sampai 1, sama dengan yang dipakai ProductPhoto di toko.
 */
export interface PhotoValue extends Photo {
  /** File baru yang akan diunggah; null bila memakai foto bawaan atau foto lama (src). */
  file: File | null;
}

export interface PhotoPreview {
  label: string;
  width: number;
  height: number;
}

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024;
const STAGE_MAX_H = 300;

/** Bagian foto yang terlihat di kotak berasio `boxRatio`, dalam pecahan lebar/tinggi foto (rumus sama dengan focusStyle). */
function cropRect(p: Photo, imgRatio: number, boxRatio: number) {
  const coverW = imgRatio >= boxRatio ? imgRatio / boxRatio : 1;
  const coverH = imgRatio >= boxRatio ? 1 : boxRatio / imgRatio;
  const w = coverW * p.zoom;
  const h = coverH * p.zoom;
  const clamp = (v: number, size: number) => Math.min(0, Math.max(1 - size, v));
  const left = clamp(0.5 - p.x * w, w);
  const top = clamp(0.5 - p.y * h, h);
  return { x: -left / w, y: -top / h, w: 1 / w, h: 1 / h };
}

const pct = (v: number) => `${(v * 100).toFixed(2)}%`;
const round = (v: number) => Math.round(v * 1000) / 1000;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Tambahkan field foto ke FormData sesuai aturan API (photo ATAU photoSrc, lalu photoZoom/X/Y). */
export function appendPhoto(fd: FormData, v: PhotoValue) {
  if (v.file) fd.append("photo", v.file);
  else if (v.src) fd.append("photoSrc", v.src);
  fd.append("photoZoom", String(round(v.zoom)));
  fd.append("photoX", String(round(v.x)));
  fd.append("photoY", String(round(v.y)));
}

export const emptyPhoto = (): PhotoValue => ({ src: "", file: null, zoom: 1, x: 0.5, y: 0.5 });

const photoName = (src: string) =>
  src
    .split("/")
    .pop()!
    .replace(/\.\w+$/, "")
    .replace(/-/g, " ");

export function PhotoField({
  value,
  onChange,
  previews,
  error,
  label = "Foto",
  kind = "produk",
}: {
  value: PhotoValue;
  onChange: (v: PhotoValue) => void;
  previews: PhotoPreview[];
  error?: string;
  label?: string;
  kind?: string;
}) {
  const id = useId();
  const builtins = useQuery({ queryKey: ["admin", "photos"], queryFn: () => api.get<{ photos: string[] }>("/admin/photos"), staleTime: Infinity });
  // Foto awal (saat mengubah): unggahan lama tetap bisa dipilih lagi, dan crop awalnya dikembalikan
  const [initial] = useState<PhotoValue>(value);
  const original = initial.src.startsWith("/uploads/") ? initial.src : null;
  const [upload, setUpload] = useState<{ file: File; url: string } | null>(() => (value.file ? { file: value.file, url: value.src } : null));
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const urls = useRef<string[]>([]);

  useEffect(() => {
    const list = urls.current;
    return () => list.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const pickFile = (file: File | undefined) => {
    if (!file) return;
    if (!TYPES.includes(file.type)) {
      setFileError("Foto harus JPG, PNG, atau WEBP.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setFileError(`Ukuran foto ${(file.size / 1024 / 1024).toFixed(1).replace(".", ",")} MB, maksimal 5 MB.`);
      return;
    }
    setFileError(null);
    if (upload) {
      URL.revokeObjectURL(upload.url);
      urls.current = urls.current.filter((u) => u !== upload.url);
    }
    const url = URL.createObjectURL(file);
    urls.current.push(url);
    setUpload({ file, url });
    onChange({ src: url, file, zoom: 1, x: 0.5, y: 0.5 });
  };

  const choose = (src: string) => {
    if (src === value.src) return;
    setFileError(null);
    if (src === initial.src) {
      onChange(initial);
      return;
    }
    const isUpload = upload && src === upload.url;
    // Foto lain mulai dari tengah tanpa zoom
    onChange({ src, file: isUpload ? upload.file : null, zoom: 1, x: 0.5, y: 0.5 });
  };

  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setDragOver(false);
    pickFile(e.dataTransfer.files?.[0]);
  };

  const options: { src: string; label: string }[] = [
    ...(upload ? [{ src: upload.url, label: `Unggahan baru: ${upload.file.name}` }] : []),
    ...(original ? [{ src: original, label: "Foto saat ini" }] : []),
    ...(builtins.data?.photos ?? []).map((src) => ({ src, label: `Foto bawaan ${photoName(src)}` })),
  ];

  const errId = `${id}-err`;
  const shownError = fileError ?? error;

  return (
    <fieldset className={"gd-photo" + (shownError ? " is-invalid" : "")} aria-describedby={shownError ? errId : undefined}>
      <legend className="gd-fieldset__legend">{label}</legend>

      <div className="gd-photo__source">
        <label
          className={"gd-drop" + (dragOver ? " is-over" : "")}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
        >
          <input
            type="file"
            className="sr-only"
            accept="image/jpeg,image/png,image/webp"
            data-photo-input
            aria-invalid={shownError ? true : undefined}
            onChange={(e) => {
              pickFile(e.currentTarget.files?.[0]);
              e.currentTarget.value = "";
            }}
          />
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" className="gd-drop__icon">
            <path d="M12 16V4m0 0l-4.5 4.5M12 4l4.5 4.5M4 15v3.5A1.5 1.5 0 005.5 20h13a1.5 1.5 0 001.5-1.5V15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="gd-drop__text">
            <strong>{upload ? "Ganti foto unggahan" : `Unggah foto ${kind}`}</strong>
            <span>Klik atau seret file ke sini. JPG, PNG, atau WEBP, maksimal 5 MB.</span>
          </span>
        </label>

        <div className="gd-picks" role="radiogroup" aria-label="Pilih foto">
          {options.map((o) => (
            <label key={o.src} className={"gd-pick" + (value.src === o.src ? " is-active" : "")} title={o.label}>
              <input type="radio" className="sr-only" name={`${id}-src`} checked={value.src === o.src} onChange={() => choose(o.src)} />
              <span className="sr-only">{o.label}</span>
              <ProductPhoto photo={{ src: o.src, zoom: 1, x: 0.5, y: 0.5 }} />
              {o.src === upload?.url && <span className="gd-pick__tag">Baru</span>}
            </label>
          ))}
          {builtins.isPending && <span className="gd-sub">Memuat foto bawaan...</span>}
        </div>
      </div>

      {shownError && (
        <p id={errId} className="gd-field__error" role="alert">
          {shownError}
        </p>
      )}

      {value.src ? <CropEditor value={value} onChange={onChange} previews={previews} /> : <p className="gd-photo__none">Pilih atau unggah foto untuk mengatur potongannya.</p>}
    </fieldset>
  );
}

function CropEditor({ value, onChange, previews }: { value: PhotoValue; onChange: (v: PhotoValue) => void; previews: PhotoPreview[] }) {
  const id = useId();
  const stage = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState<{ src: string; r: number } | null>(null);
  const imgRatio = ratio?.src === value.src ? ratio.r : null;
  const [dragging, setDragging] = useState(false);

  const setFocusAt = (clientX: number, clientY: number) => {
    const r = stage.current?.getBoundingClientRect();
    if (!r || !r.width) return;
    onChange({ ...value, x: round(clamp01((clientX - r.left) / r.width)), y: round(clamp01((clientY - r.top) / r.height)) });
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    setFocusAt(e.clientX, e.clientY);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging) setFocusAt(e.clientX, e.clientY);
  };
  const endDrag = () => setDragging(false);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.1 : 0.02;
    let { x, y, zoom } = value;
    if (e.key === "ArrowLeft") x -= step;
    else if (e.key === "ArrowRight") x += step;
    else if (e.key === "ArrowUp") y -= step;
    else if (e.key === "ArrowDown") y += step;
    else if (e.key === "+" || e.key === "=") zoom += 0.1;
    else if (e.key === "-") zoom -= 0.1;
    else if (e.key === "Home") (x = 0.5), (y = 0.5);
    else return;
    e.preventDefault();
    onChange({ ...value, x: round(clamp01(x)), y: round(clamp01(y)), zoom: round(Math.min(3, Math.max(1, zoom))) });
  };

  // Satu kotak per rasio unik (kotak kedua tidak digambar bila rasionya sama dengan yang pertama)
  const shapes = previews.filter((p, i) => previews.findIndex((q) => q.width / q.height === p.width / p.height) === i);
  const rects = imgRatio ? shapes.map((p, i) => ({ ...cropRect(value, imgRatio, p.width / p.height), main: i === 0, label: p.label })) : [];
  const hint =
    shapes.length > 1
      ? `Klik atau seret di foto untuk memilih titik fokus. Garis tegas: ${shapes[0].label.toLowerCase()}, garis putus-putus: ${shapes[1].label.toLowerCase()}.`
      : "Klik atau seret di foto untuk memilih titik fokus. Kotak putih: bagian yang terlihat di toko.";
  const stageStyle = { "--r": imgRatio ?? 1.5, "--h": `${STAGE_MAX_H}px` } as CSSProperties;
  const zoomText = `${value.zoom.toFixed(2).replace(".", ",")}x`;
  const readout = `Titik fokus ${Math.round(value.x * 100)}% dari kiri, ${Math.round(value.y * 100)}% dari atas, zoom ${zoomText}.`;

  return (
    <div className="gd-crop">
      <div className="gd-crop__editor">
        <p className="gd-crop__hint" id={`${id}-hint`}>
          {hint}
        </p>
        <div
          ref={stage}
          className={"gd-crop__stage" + (dragging ? " is-dragging" : "") + (imgRatio ? "" : " is-loading")}
          style={stageStyle}
          tabIndex={0}
          role="group"
          aria-label="Titik fokus foto. Tombol panah menggeser, Shift untuk langkah besar, plus dan minus untuk zoom."
          aria-describedby={`${id}-read`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={onKey}
        >
          <img
            src={value.src}
            alt=""
            draggable={false}
            onLoad={(e) => setRatio({ src: value.src, r: e.currentTarget.naturalWidth / e.currentTarget.naturalHeight })}
          />
          {rects.map((r) => (
            <span
              key={r.label}
              className={"gd-crop__rect" + (r.main ? " is-main" : "")}
              style={{ left: pct(r.x), top: pct(r.y), width: pct(r.w), height: pct(r.h) }}
              aria-hidden="true"
            />
          ))}
          <span className="gd-crop__dot" style={{ left: pct(value.x), top: pct(value.y) }} aria-hidden="true" />
        </div>
        <p className="gd-crop__read" id={`${id}-read`}>
          {readout}
        </p>
        <div className="gd-crop__controls">
          <label className="gd-zoom" htmlFor={`${id}-zoom`}>
            <span>Zoom</span>
            <input
              id={`${id}-zoom`}
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={value.zoom}
              aria-valuetext={zoomText}
              onChange={(e) => onChange({ ...value, zoom: Number(e.target.value) })}
            />
            <output className="mono" htmlFor={`${id}-zoom`}>
              {zoomText}
            </output>
          </label>
          <button type="button" className="gd-reset" onClick={() => onChange({ ...value, zoom: 1, x: 0.5, y: 0.5 })} disabled={value.zoom === 1 && value.x === 0.5 && value.y === 0.5}>
            Kembali ke tengah
          </button>
        </div>
      </div>

      <div className="gd-crop__previews" aria-label="Pratinjau di toko" role="group">
        {previews.map((p) => (
          <figure key={p.label} className="gd-crop__prev">
            <ProductPhoto photo={value} style={{ width: "100%", maxWidth: p.width, aspectRatio: `${p.width} / ${p.height}` }} />
            <figcaption>
              {p.label} <span className="mono">{p.width} x {p.height}</span>
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
