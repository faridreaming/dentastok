import { useState, type ComponentProps, type ReactNode } from "react";
import { Link } from "react-router";
import { Layout } from "../../components/Layout";

/** Kerangka halaman Masuk dan Daftar: header dan footer sederhana seperti versi statis. */
export function AuthLayout({
  title,
  note,
  linkTo,
  linkLabel,
  children,
}: {
  title: string;
  note: string;
  linkTo: string;
  linkLabel: string;
  children: ReactNode;
}) {
  return (
    <Layout page="auth" title={title} header={false} footer={false}>
      <header className="auth-bar">
        <div className="wrap">
          <Link className="logo" to="/" aria-label="DentaStok, beranda">
            DentaStok
            <img src="/icons/logo-mark.svg" width={7} height={13} alt="" />
          </Link>
          <p className="auth-bar__note">{note}</p>
          <Link className="auth-link" to={linkTo}>
            {linkLabel}
          </Link>
        </div>
      </header>
      {children}
      <footer className="auth-foot">
        <div className="wrap">
          <span>© 2026 DentaStok, Medan</span>
          <span>Butuh bantuan? WhatsApp 0812 3456 7890</span>
        </div>
      </footer>
    </Layout>
  );
}

/** Kolom kata sandi dengan tombol lihat/sembunyikan. */
export function PasswordInput(props: Omit<ComponentProps<"input">, "type">) {
  const [show, setShow] = useState(false);
  return (
    <div className="input">
      <input {...props} type={show ? "text" : "password"} />
      <button
        className="input__eye"
        type="button"
        aria-pressed={show}
        aria-label={show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
        aria-controls={props.id}
        onClick={() => setShow((v) => !v)}
      >
        <img src="/icons/eye.svg" width={18} height={18} alt="" />
      </button>
    </div>
  );
}

/** Pesan galat di bawah satu kolom. */
export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p className="field__error" id={id} role="alert">
      {message}
    </p>
  );
}
