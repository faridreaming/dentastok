import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Photo } from "../lib/api";
import { stockInfo } from "../lib/format";

/** Posisi foto seperti crop Figma: cover, diperbesar `zoom` kali, titik fokus (x, y) di tengah, tidak keluar tepi. */
export function focusStyle(photo: Photo, imgRatio: number, boxRatio: number): CSSProperties {
  const coverW = imgRatio >= boxRatio ? imgRatio / boxRatio : 1;
  const coverH = imgRatio >= boxRatio ? 1 : boxRatio / imgRatio;
  const w = coverW * photo.zoom * 100;
  const h = coverH * photo.zoom * 100;
  const clamp = (v: number, size: number) => Math.min(0, Math.max(100 - size, v));
  return { left: `${clamp(50 - photo.x * w, w)}%`, top: `${clamp(50 - photo.y * h, h)}%`, width: `${w}%`, height: `${h}%` };
}

/**
 * Foto produk di dalam kotak ber-radius (.foto).
 * Setelah foto dimuat, ukuran aslinya dan ukuran kotak dipakai untuk menghitung crop (focusStyle),
 * jadi hasilnya sama dengan mockup di ukuran kotak berapa pun.
 */
export function ProductPhoto({
  photo,
  alt = "",
  className = "",
  style,
}: {
  photo: Photo | null | undefined;
  alt?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [imgRatio, setImgRatio] = useState<number | null>(null);
  const [boxRatio, setBoxRatio] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => el.clientHeight && setBoxRatio(el.clientWidth / el.clientHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const readImg = (img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth) setImgRatio(img.naturalWidth / img.naturalHeight);
  };

  const imgStyle: CSSProperties =
    photo && imgRatio && boxRatio
      ? focusStyle(photo, imgRatio, boxRatio)
      : { inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: photo ? `${photo.x * 100}% ${photo.y * 100}%` : undefined };

  return (
    <div ref={box} className={"foto " + className} style={style}>
      {photo && <img ref={readImg} src={photo.src} alt={alt} loading="lazy" style={imgStyle} onLoad={(e) => readImg(e.currentTarget)} />}
    </div>
  );
}

/** Meter stok lima ruas (.meter dari style.css). */
export function Meter({ stock, restockDate }: { stock: number; restockDate?: string | null }) {
  const info = stockInfo({ stock, restockDate: restockDate ?? null });
  return (
    <span className="meter" data-level={info.level === "out" ? undefined : info.level} aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <i key={i} className={i < info.bars ? "on" : undefined} />
      ))}
    </span>
  );
}

/** Meter + label stok, mis. "24 tersedia", "Sisa 6", "Habis, masuk 30 Sep". */
export function StockStatus({ stock, restockDate, className = "" }: { stock: number; restockDate: string | null; className?: string }) {
  const info = stockInfo({ stock, restockDate });
  const mod = info.level === "low" ? " stock--low" : info.level === "out" ? " stock--out" : "";
  return (
    <div className={"stock" + mod + " " + className}>
      <Meter stock={stock} restockDate={restockDate} />
      {info.label}
    </div>
  );
}

export function Icon({ name, size = 16, alt = "", className }: { name: string; size?: number; alt?: string; className?: string }) {
  return <img src={`/icons/${name}.svg`} width={size} height={size} alt={alt} className={className} />;
}

/** Status memuat dan galat yang seragam. */
export function LoadState({ error, label = "Memuat data" }: { error?: Error | null; label?: string }) {
  if (error) {
    return (
      <div className="panel" role="alert" style={{ padding: 24, color: "var(--danger)" }}>
        {error.message}
      </div>
    );
  }
  return (
    <div className="panel" aria-busy="true" style={{ padding: 24, color: "var(--muted)" }}>
      {label}...
    </div>
  );
}
