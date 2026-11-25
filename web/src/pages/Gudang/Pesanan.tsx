import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { useToast } from "../../components/Toast";
import { LoadState } from "../../components/ui";
import { api, type OrderStatus } from "../../lib/api";
import { dateShort, dayMonth, rupiah, timeHM } from "../../lib/format";
import { FilterChip, STATUS_LABEL, STATUSES, useRefreshAll, type AdminOrder, type AdminOrders } from "./shared";

/** Alasan cepat saat gudang membatalkan pesanan. "lain" membuka isian bebas. */
const REASONS = ["Stok tidak mencukupi", "Permintaan pelanggan", "Alamat tidak terjangkau"];

type Update = { order: AdminOrder; status: "dikirim" | "selesai" | "dibatalkan"; reason?: string };

export function OrdersTab() {
  const [params, setParams] = useSearchParams();
  const rawStatus = params.get("status") ?? "";
  const status = (STATUSES as string[]).includes(rawStatus) ? (rawStatus as OrderStatus) : "";
  const toast = useToast();
  const refresh = useRefreshAll();
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const cancelBtns = useRef<Record<number, HTMLButtonElement | null>>({});

  const orders = useQuery({
    queryKey: ["admin", "orders", status],
    queryFn: () => api.get<AdminOrders>(`/admin/orders${status ? `?status=${status}` : ""}`),
  });
  // Tampilkan 20 pesanan dulu, sisanya lewat tombol "Tampilkan lebih banyak"
  const PAGE = 20;
  const [shown, setShown] = useState(PAGE);
  const [shownFor, setShownFor] = useState(status);
  if (shownFor !== status) {
    setShownFor(status);
    setShown(PAGE);
  }
  const counts = orders.data?.counts ?? {};
  const total = STATUSES.reduce((s, k) => s + (counts[k] ?? 0), 0);

  const update = useMutation({
    mutationFn: (v: Update) => api.patch(`/admin/orders/${v.order.id}`, v.status === "dibatalkan" ? { status: v.status, reason: v.reason } : { status: v.status }),
    onSuccess: async (_d, v) => {
      setConfirmId(null);
      const msg = {
        dikirim: `${v.order.invoiceNo} ditandai dikirim`,
        selesai: `${v.order.invoiceNo} ditandai diterima`,
        dibatalkan: `${v.order.invoiceNo} dibatalkan, stok dikembalikan`,
      }[v.status];
      toast(msg);
      await refresh();
    },
    // Galat pembatalan tampil di formulir alasannya; galat lain lewat toast.
    onError: (err, v) => v.status !== "dibatalkan" && toast(err.message),
  });
  const busyId = update.isPending ? update.variables?.order.id : undefined;

  const setStatus = (s: OrderStatus | "") => {
    const next = new URLSearchParams(params);
    if (s) next.set("status", s);
    else next.delete("status");
    setParams(next, { replace: true });
    setConfirmId(null);
  };

  const closeConfirm = (id: number) => {
    setConfirmId(null);
    update.reset();
    requestAnimationFrame(() => cancelBtns.current[id]?.focus());
  };

  return (
    <div className="gd-stack">
      <div className="gd-toolbar">
        <div className="gd-filters" role="group" aria-label="Saring status pesanan">
          <FilterChip active={!status} onClick={() => setStatus("")} label="Semua" count={orders.data ? total : undefined} />
          {STATUSES.map((s) => (
            <FilterChip key={s} active={status === s} onClick={() => setStatus(s)} label={STATUS_LABEL[s]} count={orders.data ? counts[s] ?? 0 : undefined} />
          ))}
        </div>
        <p className="gd-toolbar__note">Pesanan sebelum 14.00 WIB dikirim hari ini untuk zona Medan.</p>
      </div>

      {orders.isPending || orders.error ? (
        <LoadState error={orders.error} label="Memuat pesanan" />
      ) : orders.data.orders.length === 0 ? (
        <div className="panel gd-empty">
          <strong>{status ? `Tidak ada pesanan ${STATUS_LABEL[status].toLowerCase()}` : "Belum ada pesanan"}</strong>
          <span>Pesanan baru dari lab akan muncul di sini setelah pembayaran berhasil.</span>
        </div>
      ) : (
        <div className="panel gd-table gd-table--orders">
          <div className="gd-thead" aria-hidden="true">
            <span>Faktur</span>
            <span>Lab</span>
            <span>Kota dan pengiriman</span>
            <span className="r">Total</span>
            <span>Status</span>
            <span className="r">Aksi</span>
          </div>
          <ul className="gd-rows">
            {orders.data.orders.slice(0, shown).map((o) => (
              <li key={o.id} className={"gd-row" + (confirmId === o.id ? " is-confirming" : "")}>
                <div className="gd-cell gd-cell--inv">
                  <span className="mono gd-inv">{o.invoiceNo}</span>
                  <span className="gd-sub">
                    {dateShort(o.createdAt)}, {timeHM(o.createdAt)} WIB
                  </span>
                </div>
                <div className="gd-cell gd-cell--lab">
                  <strong>{o.orgName}</strong>
                  <span className="gd-sub">
                    Penerima {o.recipientName}, {o.itemCount} barang
                  </span>
                </div>
                <div className="gd-cell gd-cell--ship">
                  <span>{o.cityZone}</span>
                  <span className="gd-sub">
                    {o.shippingName}
                    {o.resi && (
                      <>
                        <br />
                        <span className="mono">{o.resi}</span>
                      </>
                    )}
                  </span>
                </div>
                <div className="gd-cell gd-cell--total">
                  <span className="gd-label">Total</span>
                  <strong>{rupiah(o.total)}</strong>
                </div>
                <div className="gd-cell gd-cell--status">
                  <span className={`status status--${o.status}`}>{STATUS_LABEL[o.status]}</span>
                </div>
                <div className="gd-cell gd-cell--act">
                  {confirmId === o.id ? (
                    <span className="gd-sub">Pilih alasan pembatalan di bawah.</span>
                  ) : o.status === "diproses" ? (
                    <div className="gd-actions">
                      <button
                        ref={(el) => {
                          cancelBtns.current[o.id] = el;
                        }}
                        type="button"
                        className="btn btn--sm btn--secondary"
                        onClick={() => {
                          update.reset();
                          setConfirmId(o.id);
                        }}
                        disabled={busyId === o.id}
                      >
                        Batalkan
                      </button>
                      <button
                        type="button"
                        className="btn btn--sm btn--primary"
                        disabled={busyId === o.id}
                        aria-busy={busyId === o.id}
                        onClick={() => update.mutate({ order: o, status: "dikirim" })}
                      >
                        <img src="/icons/truck.svg" width={16} height={16} alt="" />
                        Tandai dikirim
                      </button>
                    </div>
                  ) : o.status === "dikirim" ? (
                    <div className="gd-actions">
                      <button
                        type="button"
                        className="btn btn--sm btn--primary"
                        disabled={busyId === o.id}
                        aria-busy={busyId === o.id}
                        onClick={() => update.mutate({ order: o, status: "selesai" })}
                      >
                        Tandai diterima
                      </button>
                    </div>
                  ) : o.status === "dibatalkan" ? (
                    <CancelInfo order={o} />
                  ) : (
                    <span className="gd-sub">{o.deliveredAt ? `Diterima ${dateShort(o.deliveredAt)}` : "Tidak ada aksi"}</span>
                  )}
                </div>

                {confirmId === o.id && (
                  <CancelForm
                    order={o}
                    busy={busyId === o.id}
                    error={update.isError && update.variables?.order.id === o.id ? update.error.message : null}
                    onCancel={() => closeConfirm(o.id)}
                    onSubmit={(reason) => update.mutate({ order: o, status: "dibatalkan", reason })}
                  />
                )}
              </li>
            ))}
          </ul>
          {orders.data.orders.length > shown && (
            <div className="gd-more">
              <button type="button" className="btn btn--secondary" onClick={() => setShown((n) => n + PAGE)}>
                Tampilkan lebih banyak ({orders.data.orders.length - shown} lagi)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** "Dibatalkan pelanggan, 25 Nov: Salah pesan" */
function CancelInfo({ order: o }: { order: AdminOrder }) {
  const who = o.cancelledBy === "pelanggan" ? "pelanggan" : o.cancelledBy === "gudang" ? "gudang" : null;
  return (
    <p className="gd-cancelled" title={o.cancelledAt ? `${dateShort(o.cancelledAt)}, ${timeHM(o.cancelledAt)} WIB` : undefined}>
      <strong>
        Dibatalkan{who ? ` ${who}` : ""}
        {o.cancelledAt ? `, ${dayMonth(o.cancelledAt)}` : ""}
        {o.cancelReason ? ":" : ""}
      </strong>
      {o.cancelReason && <span> {o.cancelReason}</span>}
    </p>
  );
}

function CancelForm({
  order,
  busy,
  error,
  onCancel,
  onSubmit,
}: {
  order: AdminOrder;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: (reason: string) => void;
}) {
  const [choice, setChoice] = useState<string>("");
  const [other, setOther] = useState("");
  const first = useRef<HTMLInputElement>(null);
  const otherRef = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => first.current?.focus(), []);
  useEffect(() => {
    if (choice === "lain") otherRef.current?.focus();
  }, [choice]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const reason = choice === "lain" ? other.trim() : choice;
    if (!reason) return;
    onSubmit(reason);
  };

  return (
    <form className="gd-cancel" onSubmit={submit} aria-labelledby={`${id}-title`} onKeyDown={(e) => e.key === "Escape" && !busy && onCancel()}>
      <p id={`${id}-title`} className="gd-cancel__title">
        Batalkan {order.invoiceNo}? Stok {order.itemCount} barang dikembalikan ke gudang.
      </p>
      <fieldset className="gd-cancel__reasons" disabled={busy}>
        <legend>Alasan pembatalan</legend>
        {REASONS.map((r, i) => (
          <label key={r} className={"gd-reason" + (choice === r ? " is-on" : "")}>
            <input ref={i === 0 ? first : undefined} type="radio" name={`${id}-reason`} value={r} checked={choice === r} onChange={() => setChoice(r)} required />
            {r}
          </label>
        ))}
        <label className={"gd-reason" + (choice === "lain" ? " is-on" : "")}>
          <input type="radio" name={`${id}-reason`} value="lain" checked={choice === "lain"} onChange={() => setChoice("lain")} required />
          Alasan lain
        </label>
      </fieldset>
      {choice === "lain" && (
        <label className="gd-cancel__other">
          <span>Tulis alasan</span>
          <input
            ref={otherRef}
            className="gd-cancel__input"
            type="text"
            value={other}
            onChange={(e) => setOther(e.target.value)}
            required
            minLength={3}
            maxLength={200}
            placeholder="Mis. lab menutup akun sementara"
            disabled={busy}
          />
        </label>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="gd-actions gd-cancel__actions">
        <button type="button" className="btn btn--sm btn--secondary" onClick={onCancel} disabled={busy}>
          Tidak jadi
        </button>
        <button type="submit" className="btn btn--sm btn--danger" disabled={busy} aria-busy={busy}>
          {busy ? "Membatalkan..." : "Batalkan pesanan"}
        </button>
      </div>
    </form>
  );
}
