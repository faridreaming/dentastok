import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router";
import { useToast } from "../components/Toast";
import { api, type User } from "../lib/api";
import { useMe } from "../lib/hooks";
import { AuthLayout, PasswordInput } from "./Masuk/AuthChrome";

const DEMO = { identifier: "lab.sejahtera@gmail.com", password: "sejahtera123" };

/** Hanya izinkan alamat di dalam situs ini (diawali satu "/"), bukan halaman Masuk/Daftar lagi. */
function safeNext(raw: string | null) {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return null;
  if (/^\/(masuk|daftar)(\/|\?|#|$)/.test(raw)) return null;
  return raw;
}

export function Masuk() {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const prefill = (location.state as { email?: string } | null)?.email ?? "";

  const [identifier, setIdentifier] = useState(prefill);
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const passwordRef = useRef<HTMLInputElement>(null);

  const targetFor = (user: User) => safeNext(params.get("next")) ?? (user.role === "gudang" ? "/gudang" : "/");

  // Datang dari halaman Daftar
  const fromDaftar = params.get("daftar") === "1";
  useEffect(() => {
    if (!fromDaftar) return;
    const t = window.setTimeout(() => toast("Akun lab dibuat. Silakan masuk."), 300);
    if (prefill) passwordRef.current?.focus();
    return () => window.clearTimeout(t);
  }, [fromDaftar, prefill, toast]);

  const login = useMutation({
    mutationFn: () => api.post<{ user: User }>("/auth/login", { identifier: identifier.trim(), password, remember }),
    onSuccess: ({ user }) => {
      qc.setQueryData(["me"], user);
      qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "me" });
      navigate(targetFor(user), { replace: true });
    },
  });

  // Sudah masuk: tidak perlu formulir ini lagi
  if (me.data && !login.isPending && !login.isSuccess) return <Navigate to={targetFor(me.data)} replace />;

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (login.isPending) return;
    login.mutate();
  };

  const onChange = (fn: () => void) => {
    fn();
    if (login.isError) login.reset();
  };

  const fillDemo = () => {
    onChange(() => {
      setIdentifier(DEMO.identifier);
      setPassword(DEMO.password);
    });
  };

  return (
    <AuthLayout title="Masuk" note="Belum punya akun lab?" linkTo="/daftar" linkLabel="Daftar">
      <main className="wrap auth">
        <form className="auth-card auth-card--masuk" onSubmit={onSubmit} aria-labelledby="masuk-title">
          <div className="auth-card__head">
            <h1 className="auth-card__title" id="masuk-title">
              Masuk ke DentaStok
            </h1>
            <p className="auth-card__lead">Lihat stok gudang, riwayat pesanan, dan harga langganan lab Anda.</p>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="akun">
              Email atau nomor WhatsApp
            </label>
            <div className="input">
              <input
                id="akun"
                name="akun"
                type="text"
                inputMode="email"
                autoComplete="username"
                placeholder="lab.sejahtera@gmail.com"
                value={identifier}
                onChange={(e) => onChange(() => setIdentifier(e.target.value))}
                aria-invalid={login.isError || undefined}
                aria-describedby={login.isError ? "masuk-error" : undefined}
                required
              />
            </div>
          </div>

          <div className="field">
            <div className="field__row">
              <label className="field__label" htmlFor="sandi">
                Kata sandi
              </label>
              <button className="field__aside" type="button" onClick={() => toast("Atur ulang kata sandi belum tersedia di versi demo ini")}>
                Lupa kata sandi?
              </button>
            </div>
            <PasswordInput
              ref={passwordRef}
              id="sandi"
              name="sandi"
              autoComplete="current-password"
              placeholder="Kata sandi akun lab"
              value={password}
              onChange={(e) => onChange(() => setPassword(e.target.value))}
              aria-invalid={login.isError || undefined}
              aria-describedby={login.isError ? "masuk-error" : undefined}
              required
            />
          </div>

          <label className="check">
            <input type="checkbox" name="ingat" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            <span>Ingat saya di perangkat ini</span>
          </label>

          {login.isError && (
            <p className="form-error" id="masuk-error" role="alert">
              {login.error.message}
            </p>
          )}

          <button
            className="btn btn--primary btn--lg btn--block auth-card__submit"
            type="submit"
            disabled={login.isPending}
            aria-busy={login.isPending}
          >
            {login.isPending ? "Memeriksa akun..." : "Masuk"}
          </button>

          <div className="auth-divider">
            <span>atau</span>
          </div>

          <button
            className="btn btn--secondary btn--block auth-card__alt"
            type="button"
            onClick={() => toast("Masuk dengan kode WhatsApp belum tersedia di versi demo ini")}
          >
            <img src="/icons/chat.svg" width={16} height={16} alt="" />
            Masuk dengan kode WhatsApp
          </button>

          <p className="auth-card__switch">
            Belum punya akun lab?{" "}
<Link className="auth-link" to="/daftar">
              Daftar sekarang
            </Link>
          </p>

          <div className="auth-demo">
            <p className="auth-demo__text">
              <span className="auth-demo__label">Akun demo untuk presentasi</span>
              <span>
                <span className="mono">{DEMO.identifier}</span>
                <span aria-hidden="true"> / </span>
                <span className="sr-only">, kata sandi </span>
                <span className="mono">{DEMO.password}</span>
              </span>
            </p>
            <button className="auth-demo__fill" type="button" onClick={fillDemo}>
              Isi otomatis
            </button>
          </div>
        </form>

        <section className="auth-aside" aria-labelledby="manfaat">
          <h2 className="auth-aside__title" id="manfaat">
            Setelah masuk, lab Anda bisa
          </h2>
          <ul className="auth-list">
            <Benefit title="Pesan ulang satu klik" text="Daftar belanja rutin tersimpan. Pilih, periksa jumlah, lalu bayar." />
            <Benefit title="Harga langganan" text="Potongan otomatis untuk lab yang memesan setiap bulan." />
            <Benefit title="Faktur dan riwayat" text="Semua faktur tersimpan rapi untuk pembukuan bulanan." />
          </ul>
          <p className="auth-note">
            <img src="/icons/info.svg" width={18} height={18} alt="" />
            Satu akun dipakai untuk satu lab. Teknisi lain bisa diundang dari menu Akun.
          </p>
        </section>
      </main>
    </AuthLayout>
  );
}

function Benefit({ title, text }: { title: string; text: string }) {
  return (
    <li>
      <span className="auth-list__mark">
        <img src="/icons/check-green.svg" width={15} height={15} alt="" />
      </span>
      <div className="auth-list__text">
        <strong>{title}</strong>
        <span>{text}</span>
      </div>
    </li>
  );
}
