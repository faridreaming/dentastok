/**
 * Animasi GSAP yang dipakai di seluruh aplikasi.
 * Prinsip: halus, cepat (di bawah 0,5 detik), hanya opacity dan transform, dan dimatikan
 * sepenuhnya bila pengguna memilih "kurangi gerakan" (prefers-reduced-motion).
 */
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { SplitText } from "gsap/SplitText";
import type { RefObject } from "react";

gsap.registerPlugin(useGSAP, SplitText);
gsap.defaults({ ease: "power2.out", duration: 0.4 });

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Isi halaman muncul berurutan: tiap anak langsung dari `scope` naik sedikit dan memudar masuk. */
export function usePageEnter(scope: RefObject<HTMLElement | null>, selector = ":scope > *") {
  useGSAP(
    () => {
      if (reducedMotion() || !scope.current) return;
      gsap.from(scope.current.querySelectorAll(selector), {
        autoAlpha: 0,
        y: 14,
        duration: 0.45,
        stagger: 0.06,
        clearProps: "opacity,visibility,transform",
      });
    },
    { scope },
  );
}

/**
 * Anak-anak `selector` di dalam `scope` muncul bergantian setiap kali `deps` berubah
 * (mis. grid produk setelah filter berganti).
 */
export function useStagger(scope: RefObject<HTMLElement | null>, selector: string, deps: unknown[]) {
  useGSAP(
    () => {
      if (reducedMotion() || !scope.current) return;
      const items = scope.current.querySelectorAll(selector);
      if (!items.length) return;
      gsap.from(items, { autoAlpha: 0, y: 10, duration: 0.35, stagger: 0.04, clearProps: "opacity,visibility,transform" });
    },
    { scope, dependencies: deps, revertOnUpdate: false },
  );
}

/** Judul dipecah per kata lalu naik dari balik garis (SplitText). */
export function useHeadlineReveal(target: RefObject<HTMLElement | null>) {
  useGSAP(() => {
    if (reducedMotion() || !target.current) return;
    const split = SplitText.create(target.current, { type: "words,lines", mask: "lines" });
    gsap.from(split.words, { yPercent: 100, duration: 0.6, stagger: 0.035, ease: "power3.out" });
    return () => split.revert();
  });
}

/** Meter stok mengisi dari kiri ke kanan. */
export function useMeterFill(scope: RefObject<HTMLElement | null>, deps: unknown[]) {
  useGSAP(
    () => {
      if (reducedMotion() || !scope.current) return;
      const bars = scope.current.querySelectorAll(".meter i.on");
      if (!bars.length) return;
      gsap.from(bars, { scaleX: 0, transformOrigin: "left center", duration: 0.3, stagger: 0.03, delay: 0.2, clearProps: "transform" });
    },
    { scope, dependencies: deps },
  );
}

/** Lencing kecil untuk umpan balik (mis. badge keranjang bertambah). */
export function bump(el: Element | null) {
  if (!el || reducedMotion()) return;
  gsap.fromTo(el, { scale: 1 }, { scale: 1.35, duration: 0.14, yoyo: true, repeat: 1, ease: "power1.out" });
}

/** Ikon sukses muncul memantul (halaman pembayaran berhasil, ulasan terkirim). */
export function useSuccessPop(target: RefObject<HTMLElement | null>, ready = true) {
  useGSAP(
    () => {
      if (!ready || reducedMotion() || !target.current) return;
      gsap.from(target.current, { scale: 0.4, autoAlpha: 0, duration: 0.5, ease: "back.out(2.2)", clearProps: "transform,opacity,visibility" });
    },
    { dependencies: [ready] },
  );
}

/** Angka naik dari 0 ke nilai akhirnya (mis. KPI laporan). `format` mengubah angka menjadi teks. */
export function countUp(el: HTMLElement | null, to: number, format: (n: number) => string) {
  if (!el) return;
  if (reducedMotion()) {
    el.textContent = format(to);
    return;
  }
  const obj = { v: 0 };
  gsap.to(obj, { v: to, duration: 0.8, ease: "power2.out", onUpdate: () => (el.textContent = format(Math.round(obj.v))) });
}

export { gsap, useGSAP };
