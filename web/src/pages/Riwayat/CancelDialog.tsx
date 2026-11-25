import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent } from "react";
import { useToast } from "../../components/Toast";
import { Icon } from "../../components/ui";
import { api, ApiError, type Order } from "../../lib/api";
import { dateShort, rupiah } from "../../lib/format";
import "../../styles/pages/cancel-dialog.css";

const REASONS = ["Salah pesan", "Ingin ubah jumlah", "Pengiriman terlalu lama", "Lainnya"] as const;
type Reason = (typeof REASONS)[number];

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Ke mana dana dikembalikan, sesuai metode bayar pesanan. */
function refundText(o: Pick<Order, "payment" | "total">) {
  if (o.payment.method === "tempo") return "Tagihan tempo untuk pesanan ini ikut dibatalkan, tidak ada yang perlu dibayar.";
  const to = o.payment.method === "va" ? `virtual account ${o.payment.detail}`.trim() : "akun QRIS yang dipakai membayar";
  return `Dana ${rupiah(o.total)} dikembalikan ke ${to} dalam 1 x 24 jam (simulasi).`;
}

/** Kalimat status pesanan yang dibatalkan, mis. "Dibatalkan 25 Nov 2026 oleh Anda: Salah pesan". */
export function cancelledText(o: Pick<Order, "cancelledAt" | "cancelledBy" | "cancelReason">) {
  const by = o.cancelledBy === "gudang" ? "gudang" : o.cancelledBy === "pelanggan" ? "Anda" : "";
  return `Dibatalkan${o.cancelledAt ? ` ${dateShort(o.cancelledAt)}` : ""}${by ? ` oleh ${by}` : ""}${o.cancelReason ? `: ${o.cancelReason.replace(/[.\s]+$/, "")}` : ""}`;
}

/** Hapus pesanan lama dari cache daftar dan ganti dengan versi terbaru dari server. */
function patchOrderLists(qc: ReturnType<typeof useQueryClient>, order: Order) {
  qc.setQueryData(["orders", "detail", String(order.id)], order);
  qc.setQueriesData<{ counts: Record<string, number>; orders: Order[] }>({ queryKey: ["orders", "list"] }, (d) =>
    d ? { ...d, orders: d.orders.map((o) => (o.id === order.id ? order : o)) } : d,
  );
}

/**
 * Dialog konfirmasi pembatalan pesanan oleh pelanggan.
 * Memakai <dialog> bawaan (showModal) supaya isi halaman lain tidak bisa disentuh,
 * ditambah perangkap fokus Tab dan Esc untuk menutup.
 */
export function CancelDialog({
  order,
  open,
  onClose,
  onCancelled,
}: {
  order: Order;
  open: boolean;
  onClose: () => void;
  onCancelled?: (order: Order) => void;
}) {
  const qc = useQueryClient();
  const toast = useToast();
  const ref = useRef<HTMLDialogElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const uid = useId();
  const [reason, setReason] = useState<Reason | "">("");
  const [other, setOther] = useState("");

  const cancel = useMutation({
    mutationFn: (text: string) => api.post<{ order: Order }>(`/orders/${order.id}/cancel`, { reason: text }).then((d) => d.order),
    onSuccess: (updated) => {
      patchOrderLists(qc, updated);
      void qc.invalidateQueries({ queryKey: ["orders"] });
      void qc.invalidateQueries({ queryKey: ["home"] });
      void qc.invalidateQueries({ queryKey: ["product"] });
      void qc.invalidateQueries({ queryKey: ["products"] });
      void qc.invalidateQueries({ queryKey: ["cart"] });
      toast(`Pesanan ${updated.invoiceNo} dibatalkan. Stok dikembalikan ke gudang.`);
      onCancelled?.(updated);
      onClose();
    },
    onError: (err) => {
      // Status pesanan sudah berubah di server (mis. sudah dikirim): muat ulang supaya tampilan ikut benar.
      if (err instanceof ApiError && (err.status === 400 || err.status === 404)) void qc.invalidateQueries({ queryKey: ["orders"] });
    },
  });

  // Buka dan tutup dialog bawaan, simpan elemen pemicu untuk mengembalikan fokus.
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      returnTo.current = document.activeElement as HTMLElement | null;
      setReason("");
      setOther("");
      cancel.reset();
      d.showModal();
      d.querySelector<HTMLElement>("input[type=radio]")?.focus();
    } else if (!open && d.open) {
      d.close();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Setelah tertutup, kembalikan fokus ke pemicu (atau ke tempat lain bila pemicunya sudah hilang).
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onClosed = () => {
      const el = returnTo.current;
      requestAnimationFrame(() => {
        if (el && el.isConnected && !(el as HTMLButtonElement).disabled) el.focus();
        else document.querySelector<HTMLElement>(`[data-order-focus="${order.id}"]`)?.focus();
      });
    };
    d.addEventListener("close", onClosed);
    return () => d.removeEventListener("close", onClosed);
  }, [order.id]);

  const requestClose = () => {
    if (!cancel.isPending) onClose();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key !== "Tab") return;
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  // Klik di luar kotak dialog (di backdrop) menutup dialog.
  const onBackdrop = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) requestClose();
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (cancel.isPending || !reason) return;
    const text = reason === "Lainnya" ? other.trim() : reason;
    if (reason === "Lainnya" && text.length < 3) {
      textRef.current?.focus();
      return;
    }
    cancel.mutate(text);
  };

  const titleId = `${uid}-judul`;
  const descId = `${uid}-isi`;

  return (
    <dialog
      ref={ref}
      className="cancel-dialog"
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onKeyDown={onKeyDown}
      onClick={onBackdrop}
    >
      {open && (
        <form className="cd" onSubmit={onSubmit}>
          <div className="cd__head">
            <h2 id={titleId}>Batalkan pesanan?</h2>
            <p id={descId}>
              Pesanan <span className="mono">{order.invoiceNo}</span> belum dikirim dari gudang, jadi masih bisa dibatalkan.
            </p>
            <button className="cd__close" type="button" aria-label="Tutup" onClick={requestClose} disabled={cancel.isPending}>
              <span aria-hidden="true" />
            </button>
          </div>

          <fieldset className="cd__reasons">
            <legend>Alasan pembatalan</legend>
            {REASONS.map((r) => (
              <label className="cd__reason" key={r}>
                <input
                  type="radio"
                  name="alasan"
                  value={r}
                  checked={reason === r}
                  onChange={() => {
                    setReason(r);
                    if (cancel.isError) cancel.reset();
                    if (r === "Lainnya") requestAnimationFrame(() => textRef.current?.focus());
                  }}
                  required
                />
                <span>{r}</span>
              </label>
            ))}
            {reason === "Lainnya" && (
              <div className="cd__other">
                <label htmlFor={`${uid}-lain`}>Tulis alasannya</label>
                <textarea
                  ref={textRef}
                  id={`${uid}-lain`}
                  name="alasan_lain"
                  rows={3}
                  minLength={3}
                  maxLength={200}
                  placeholder="Mis. bahan sudah dibeli dari tempat lain"
                  value={other}
                  onChange={(e) => setOther(e.target.value)}
                  required
                />
                <span className="cd__count" aria-hidden="true">
                  {other.length}/200
                </span>
              </div>
            )}
          </fieldset>

          <div className="cd__note">
            <Icon name="info-sm" />
            <p>
              Stok {order.productCount > 1 ? `${order.productCount} produk` : "produk"} di pesanan ini dikembalikan ke gudang. {refundText(order)}
            </p>
          </div>

          {cancel.isError && (
            <p className="form-error" role="alert">
              {cancel.error.message}
            </p>
          )}

          <div className="cd__actions">
            <button className="btn btn--secondary" type="button" onClick={requestClose} disabled={cancel.isPending}>
              Kembali
            </button>
            <button
              className="btn cd__confirm"
              type="submit"
              disabled={!reason || cancel.isPending}
              aria-busy={cancel.isPending || undefined}
            >
              {cancel.isPending ? "Membatalkan..." : "Batalkan pesanan"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
