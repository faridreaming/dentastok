import { useMutation } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { api, type User } from "../lib/api";
import { AuthLayout, FieldError, PasswordInput } from "./Masuk/AuthChrome";

const ZONES = [
  "Medan Kota, zona 1",
  "Medan Baru, zona 1",
  "Medan Johor, zona 1",
  "Deli Serdang, zona 2",
  "Binjai, zona 2",
  "Luar Medan, zona 3",
];

interface FormState {
  accountType: "lab" | "klinik";
  orgName: string;
  picName: string;
  phone: string;
  email: string;
  cityZone: string;
  password: string;
  agree: boolean;
}
type Field = keyof FormState;

/** Id elemen untuk tiap kolom, dipakai untuk fokus saat ada galat dari server. */
const FIELD_ID: Record<Field, string> = {
  accountType: "jenis-lab",
  orgName: "nama-lab",
  picName: "penanggung-jawab",
  phone: "wa",
  email: "email",
  cityZone: "zona",
  password: "sandi-baru",
  agree: "setuju",
};

/** Pesan galat server menjadi galat di kolom yang bersangkutan. */
function fieldOf(message: string): Field | null {
  const m = message.toLowerCase();
  if (m.includes("email")) return "email";
  if (m.includes("whatsapp")) return "phone";
  if (m.includes("penanggung jawab")) return "picName";
  if (m.includes("nama lab")) return "orgName";
  if (m.includes("kata sandi")) return "password";
  if (m.includes("zona")) return "cityZone";
  if (m.includes("jenis usaha")) return "accountType";
  if (m.includes("syarat")) return "agree";
  return null;
}

const STRENGTH = ["Terlalu pendek", "Lemah", "Lemah", "Sedang", "Kuat", "Sangat kuat"];

/** Skor 0 sampai 5, sama dengan meter di versi statis. */
function strengthScore(v: string) {
  if (v.length < 8) return 0;
  let score = 1;
  if (/[a-z]/i.test(v)) score++;
  if (/\d/.test(v)) score++;
  if (/[a-z]/.test(v) && /[A-Z]/.test(v)) score++;
  if (/[^a-z0-9]/i.test(v) || v.length >= 14) score++;
  return score;
}

export function Daftar() {
  const navigate = useNavigate();
  const [form, setForm] = useState<FormState>({
    accountType: "lab",
    orgName: "",
    picName: "",
    phone: "",
    email: "",
    cityZone: ZONES[0],
    password: "",
    agree: false,
  });
  const [fieldError, setFieldError] = useState<{ field: Field; message: string } | null>(null);

  const register = useMutation({
    mutationFn: (body: FormState) => api.post<{ user: User }>("/auth/register", body),
    onSuccess: ({ user }) => navigate("/masuk?daftar=1", { state: { email: user.email } }),
    onError: (err) => {
      const field = fieldOf(err.message);
      setFieldError(field ? { field, message: err.message } : null);
    },
  });

  // Fokus ke kolom yang ditolak server
  useEffect(() => {
    if (fieldError) document.getElementById(FIELD_ID[fieldError.field])?.focus();
  }, [fieldError]);

  const set = <K extends Field>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (fieldError?.field === key) setFieldError(null);
    if (register.isError) register.reset();
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (register.isPending) return;
    setFieldError(null);
    register.mutate({ ...form, orgName: form.orgName.trim(), picName: form.picName.trim(), email: form.email.trim() });
  };

  const err = (f: Field) => (fieldError?.field === f ? fieldError.message : undefined);
  const invalid = (f: Field) =>
    fieldError?.field === f ? { "aria-invalid": true as const, "aria-describedby": `${FIELD_ID[f]}-error` } : {};
  const formError = register.isError && !fieldError ? register.error.message : null;

  const score = strengthScore(form.password);
  const isKlinik = form.accountType === "klinik";

  return (
    <AuthLayout title="Daftar" note="Sudah punya akun?" linkTo="/masuk" linkLabel="Masuk">
      <main className="wrap auth auth--daftar">
        <form className="auth-card auth-card--daftar" onSubmit={onSubmit} aria-labelledby="daftar-title">
          <div className="auth-card__head">
            <h1 className="auth-card__title" id="daftar-title">
              Daftarkan lab Anda
            </h1>
            <p className="auth-card__lead">Gratis dan cukup sekali. Data ini dipakai untuk alamat kirim dan faktur.</p>
          </div>

          <fieldset className="field">
            <legend className="field__label">Jenis usaha</legend>
            <div className="choices">
              <label className="choice">
                <input
                  id="jenis-lab"
                  type="radio"
                  name="jenis"
                  value="lab"
                  checked={form.accountType === "lab"}
                  onChange={() => set("accountType", "lab")}
                  required
                />
                <span className="choice__text">
                  <strong>Laboratorium gigi</strong>
                  <span>Membuat crown, gigi tiruan, dan model</span>
                </span>
              </label>
              <label className="choice">
                <input type="radio" name="jenis" value="klinik" checked={isKlinik} onChange={() => set("accountType", "klinik")} />
                <span className="choice__text">
                  <strong>Klinik atau praktik dokter gigi</strong>
                  <span>Membeli bahan untuk tindakan di klinik</span>
                </span>
              </label>
            </div>
            <FieldError id="jenis-lab-error" message={err("accountType")} />
          </fieldset>

          <div className="field-row">
            <div className="field">
              <label className="field__label" htmlFor="nama-lab">
                {isKlinik ? "Nama klinik" : "Nama laboratorium"}
              </label>
              <div className="input">
                <input
                  id="nama-lab"
                  name="nama_lab"
                  type="text"
                  autoComplete="organization"
                  placeholder={isKlinik ? "Klinik Gigi Sehat" : "Lab Gigi Sejahtera"}
                  minLength={3}
                  maxLength={120}
                  value={form.orgName}
                  onChange={(e) => set("orgName", e.target.value)}
                  {...invalid("orgName")}
                  required
                />
              </div>
              <FieldError id="nama-lab-error" message={err("orgName")} />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="penanggung-jawab">
                Nama penanggung jawab
              </label>
              <div className="input">
                <input
                  id="penanggung-jawab"
                  name="penanggung_jawab"
                  type="text"
                  autoComplete="name"
                  placeholder="Andi Pratama"
                  minLength={3}
                  maxLength={120}
                  value={form.picName}
                  onChange={(e) => set("picName", e.target.value)}
                  {...invalid("picName")}
                  required
                />
              </div>
              <FieldError id="penanggung-jawab-error" message={err("picName")} />
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label className="field__label" htmlFor="wa">
                Nomor WhatsApp
              </label>
              <div className="input">
                <input
                  id="wa"
                  name="whatsapp"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="0812 3456 7890"
                  pattern="[0-9 +\-]{10,20}"
                  title="Nomor WhatsApp, mis. 0812 3456 7890"
                  value={form.phone}
                  onChange={(e) => set("phone", e.target.value)}
                  {...invalid("phone")}
                  required
                />
              </div>
              <FieldError id="wa-error" message={err("phone")} />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="email">
                Email
              </label>
              <div className="input">
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="lab.sejahtera@gmail.com"
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                  {...invalid("email")}
                  required
                />
              </div>
              <FieldError id="email-error" message={err("email")} />
            </div>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="zona">
              Kota dan zona ongkir
            </label>
            <div className="input input--select">
              <select id="zona" name="zona" value={form.cityZone} onChange={(e) => set("cityZone", e.target.value)} {...invalid("cityZone")} required>
                {ZONES.map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </select>
              <img src="/icons/chev-down.svg" width={16} height={16} alt="" />
            </div>
            <FieldError id="zona-error" message={err("cityZone")} />
          </div>

          <div className="field">
            <label className="field__label" htmlFor="sandi-baru">
              Kata sandi
            </label>
            <PasswordInput
              id="sandi-baru"
              name="sandi"
              autoComplete="new-password"
              placeholder="Minimal 8 karakter"
              minLength={8}
              pattern="(?=.*[A-Za-z])(?=.*[0-9]).{8,}"
              title="Minimal 8 karakter, gabungan huruf dan angka"
              value={form.password}
              onChange={(e) => set("password", e.target.value)}
              aria-invalid={fieldError?.field === "password" || undefined}
              aria-describedby={fieldError?.field === "password" ? "sandi-hint sandi-baru-error" : "sandi-hint"}
              required
            />
            <p className="strength" id="sandi-hint">
              <span className="meter" data-level={score >= 3 ? "ok" : "low"} aria-hidden="true">
                {[0, 1, 2, 3, 4].map((i) => (
                  <i key={i} className={i < score ? "on" : undefined} />
                ))}
              </span>
              <span className="strength__label" aria-live="polite">
                {form.password ? STRENGTH[score] : ""}
              </span>
              <span className="strength__hint">Minimal 8 karakter, gabungan huruf dan angka</span>
            </p>
            <FieldError id="sandi-baru-error" message={err("password")} />
          </div>

          <label className="check">
            <input
              id="setuju"
              type="checkbox"
              name="setuju"
              checked={form.agree}
              onChange={(e) => set("agree", e.target.checked)}
              {...invalid("agree")}
              required
            />
            <span>Saya setuju dengan syarat pembelian dan kebijakan privasi DentaStok.</span>
          </label>
          <FieldError id="setuju-error" message={err("agree")} />

          {formError && (
            <p className="form-error" role="alert">
              {formError}
            </p>
          )}

          <button
            className="btn btn--primary btn--lg btn--block auth-card__submit"
            type="submit"
            disabled={register.isPending}
            aria-busy={register.isPending}
          >
            {register.isPending ? "Membuat akun..." : "Buat akun"}
          </button>

          <p className="auth-card__switch">
            Sudah punya akun?{" "}
            <Link className="auth-link" to="/masuk">
              Masuk
            </Link>
          </p>
        </form>

        <section className="auth-aside" aria-labelledby="langkah">
          <h2 className="auth-aside__title" id="langkah">
            Tiga langkah sampai bisa memesan
          </h2>
          <ol className="auth-list">
            <Step n={1} title="Isi data lab" text="Nama, kontak, dan zona ongkir untuk alamat kirim." />
            <Step n={2} title="Verifikasi WhatsApp" text="Kode 6 angka dikirim ke nomor yang Anda isi." />
            <Step n={3} title="Mulai memesan" text="Stok dan harga langsung terlihat di katalog." />
          </ol>
          <p className="auth-note">
            <img src="/icons/info.svg" width={18} height={18} alt="" />
            Harga langganan aktif otomatis setelah lab Anda memesan tiga kali.
          </p>
        </section>
      </main>
    </AuthLayout>
  );
}

function Step({ n, title, text }: { n: number; title: string; text: string }) {
  return (
    <li>
      <span className="auth-list__mark auth-list__mark--num" aria-hidden="true">
        {n}
      </span>
      <div className="auth-list__text">
        <strong>{title}</strong>
        <span>{text}</span>
      </div>
    </li>
  );
}
