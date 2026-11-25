import { useRef, type ReactNode } from "react";
import { gsap, reducedMotion, useGSAP } from "../lib/motion";

/** Elemen yang muncul memantul saat pertama tampil (ikon sukses). */
export function Pop({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  useGSAP(() => {
    if (reducedMotion() || !ref.current) return;
    gsap.from(ref.current, { scale: 0.3, autoAlpha: 0, duration: 0.55, delay: 0.15, ease: "back.out(2.4)", clearProps: "transform,opacity,visibility" });
  });
  return (
    <span ref={ref} className={className}>
      {children}
    </span>
  );
}

/**
 * Wadah yang anak-anaknya (selector) muncul bergantian setiap kali `animateKey` berubah,
 * mis. grid produk setelah filter atau halaman berganti.
 */
export function Stagger({
  as: Tag = "div",
  className,
  style,
  selector = ":scope > *",
  animateKey,
  children,
}: {
  as?: "div" | "ul" | "section";
  className?: string;
  style?: React.CSSProperties;
  selector?: string;
  animateKey: string | number;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      if (reducedMotion() || !ref.current) return;
      const items = ref.current.querySelectorAll(selector);
      if (!items.length) return;
      gsap.from(items, { autoAlpha: 0, y: 12, duration: 0.35, stagger: 0.045, clearProps: "opacity,visibility,transform" });
    },
    { scope: ref, dependencies: [animateKey] },
  );
  return (
    <Tag ref={ref as never} className={className} style={style}>
      {children}
    </Tag>
  );
}
