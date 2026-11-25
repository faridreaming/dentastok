import { useEffect, useId, useRef, type ReactNode } from "react";

/**
 * Dialog modal memakai <dialog> bawaan (showModal): isi di luar dialog tidak bisa difokus,
 * Esc menutup, fokus kembali ke tombol pembuka saat ditutup.
 * variant "drawer" = panel dari kanan (layar penuh di ponsel), "modal" = kotak kecil di tengah.
 */
export function Dialog({
  title,
  description,
  onClose,
  busy = false,
  variant = "modal",
  footer,
  children,
  className = "",
}: {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  busy?: boolean;
  variant?: "drawer" | "modal";
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);
  useEffect(() => {
    closeRef.current = onClose;
    busyRef.current = busy;
  });

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    const opener = document.activeElement as HTMLElement | null;
    const root = document.documentElement;
    const prevOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    if (!dlg.open) dlg.showModal();
    dlg.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onCancel = (e: Event) => {
      e.preventDefault();
      if (!busyRef.current) closeRef.current();
    };
    dlg.addEventListener("cancel", onCancel);
    return () => {
      dlg.removeEventListener("cancel", onCancel);
      if (dlg.open) dlg.close();
      root.style.overflow = prevOverflow;
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog ref={ref} className={`gd-dialog gd-dialog--${variant} ${className}`} aria-labelledby={`${id}-t`} aria-describedby={description ? `${id}-d` : undefined}>
      <div className="gd-dialog__inner">
        <header className="gd-dialog__head">
          <div className="gd-dialog__titles">
            <h2 id={`${id}-t`} className="gd-dialog__title">
              {title}
            </h2>
            {description && (
              <p id={`${id}-d`} className="gd-dialog__desc">
                {description}
              </p>
            )}
          </div>
          <button type="button" className="gd-dialog__close" onClick={() => !busy && onClose()} disabled={busy} aria-label="Tutup">
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <path d="M4 4l10 10M14 4L4 14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        {children}
        {footer}
      </div>
    </dialog>
  );
}

/** Dialog konfirmasi kecil: pesan, galat server, tombol Batal dan aksi. */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  pendingLabel,
  danger = true,
  pending,
  confirmDisabled = false,
  error,
  onConfirm,
  onClose,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  pendingLabel: string;
  danger?: boolean;
  pending: boolean;
  confirmDisabled?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      title={title}
      onClose={onClose}
      busy={pending}
      footer={
        <div className="gd-dialog__foot">
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={pending} data-autofocus>
            Batal
          </button>
          <button type="button" className={"btn " + (danger ? "btn--danger" : "btn--primary")} onClick={onConfirm} disabled={pending || confirmDisabled} aria-busy={pending}>
            {pending ? pendingLabel : confirmLabel}
          </button>
        </div>
      }
    >
      <div className="gd-dialog__body gd-confirm-body">
        {children}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
