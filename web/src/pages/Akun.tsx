import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Layout } from "../components/Layout";
import { useToast } from "../components/Toast";
import { Icon, LoadState } from "../components/ui";
import { api, type User } from "../lib/api";
import { dateLong, rupiah } from "../lib/format";
import { useLogout, useMe } from "../lib/hooks";
import { FieldError, PasswordInput } from "./Masuk/AuthChrome";

/** Pilihan kota dan zona ongkir, sama dengan Daftar dan Checkout. */
const ZONES = [
  "Medan Kota, zona 1",
  "Medan Baru, zona 1",
  "Medan Johor, zona 1",
  "Deli Serdang, zona 2",
  "Binjai, zona 2",
  "Luar Medan, zona 3",
];

interface Stats {
  orders: number;
  spent: number;
  saved: number;
  memberSince: string | null;
  firstOrderAt: string | null;
}

/** "Mei 2026" */
const monthYear = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "Asia/Jakarta" }) : "";

/** Sama dengan normalizePhone di server: angka saja, awalan 62 menjadi 0. */
function normalizePhone(raw: string) {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("62")) digits = "0" + digits.slice(2);
  return digits;
}

/** "081234567890" menjadi "0812 3456 7890". */
const formatPhone = (p: string) => (/^\d{10,14}$/.test(p) ? p.replace(/^(\d{4})(\d{4})(\d+)$/, "$1 $2 $3") : p);

/** Huruf awal nama lab untuk avatar, mis. "Lab Gigi Sejahtera" menjadi "GS". */
function initials(name: string) {
  const words = name
    .replace(/^(lab(oratorium)?|klinik)\s+/i, "")
    .split(/\s+/)
    .filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? name).slice(0, 2)).toUpperCase();
}

export function Akun() {
  const me = useMe();
  const stats = useQuery({
    // Di bawah ["orders"] supaya ikut segar setiap kali pesanan berubah (checkout, pembatalan).
    queryKey: ["orders", "stats"],
    queryFn: () => api.get<Stats>("/me/stats"),
  });
  const user = me.data;

  return (
    <Layout page="akun" activeLink="akun" title="Akun saya">
      <main className="wrap page acc">
        <div className="acc__title">
          <h1>Akun saya</h1>
          <p>Data lab dipakai untuk alamat kirim, faktur, dan kontak WhatsApp dari gudang.</p>
        </div>

        {!user ? (
          <LoadState error={me.error} label="Memuat akun" />
        ) : (
          <>
            <Summary user={user} stats={stats.data} error={stats.error} />
            <div className="acc__body">
              <div className="acc__main">
                <ProfileForm user={user} />
                <PasswordForm email={user.email} />
              </div>
              <aside className="acc__side">
                <SignOut user={user} />
                <section className="panel acc-help" aria-labelledby="bantuan-akun">
                  <h2 id="bantuan-akun">Butuh bantuan?</h2>
                  <p>Ingin pindah ke tempo, ganti jenis akun, atau menutup akun? Hubungi kami lewat WhatsApp 0812 3456 7890.</p>
                  <Link className="link-arrow" to="/bantuan">
                    Pusat bantuan
                    <Icon name="arrow-green" />
                  </Link>
                </section>
              </aside>
            </div>
          </>
        )}
      </main>
    </Layout>
  );
}

/* ---------- Ringkasan akun ---------- */

function Summary({ user, stats, error }: { user: User; stats?: Stats; error: Error | null }) {
  const since = monthYear(stats?.memberSince ?? null);
  return (
    <section className="panel acc-hero" aria-labelledby="ringkasan-akun">
      <div className="acc-hero__head">
        <span className="acc-hero__avatar" aria-hidden="true">
          {initials(user.orgName)}
        </span>
        <div className="acc-hero__who">
          <div className="acc-hero__name">
            <h2 id="ringkasan-akun">{user.orgName}</h2>
            {user.isSubscriber && <span className="acc-badge">Lab langganan</span>}
          </div>
          <p>
            {user.accountType === "klinik" ? "Klinik atau praktik dokter gigi" : "Laboratorium gigi"}
            <span className="dot" aria-hidden="true" />
            {user.picName}
            {since && (
              <>
                <span className="dot" aria-hidden="true" />
                Anggota sejak {since}
              </>
            )}
          </p>
        </div>
        <Link className="link-arrow acc-hero__link" to="/riwayat">
          Riwayat pesanan
          <Icon name="arrow-green" />
        </Link>
      </div>

      {error ? (
        <p className="acc-hero__error" role="alert">
          {error.message}
        </p>
      ) : (
        <dl className="acc-stats" aria-busy={!stats || undefined}>
          <div className="acc-stat">
            <dt>Total pesanan</dt>
            <dd className="acc-stat__value">{stats ? stats.orders : "..."}</dd>
            <dd className="acc-stat__note">
              {stats?.firstOrderAt ? (
                <>
                  Pertama {dateLong(stats.firstOrderAt)}.{" "}
                  <Link to="/riwayat">
                    Lihat semua<span className="sr-only"> pesanan</span>
                  </Link>
                </>
              ) : stats ? (
                <>
                  Belum ada pesanan. <Link to="/katalog">Lihat katalog</Link>
                </>
              ) : (
                " "
              )}
            </dd>
          </div>
          <div className="acc-stat">
            <dt>Total belanja</dt>
            <dd className="acc-stat__value">{stats ? rupiah(stats.spent) : "..."}</dd>
            <dd className="acc-stat__note">Termasuk ongkir, tanpa pesanan yang dibatalkan.</dd>
          </div>
          <div className="acc-stat">
            <dt>Hemat dari harga langganan</dt>
            <dd className={"acc-stat__value" + (stats && stats.saved > 0 ? " acc-stat__value--saved" : "")}>{stats ? rupiah(stats.saved) : "..."}</dd>
            <dd className="acc-stat__note">
              {user.isSubscriber ? (
                <>
                  Harga langganan aktif untuk lab Anda. <Link to="/riwayat?status=selesai">Pesan ulang</Link>
                </>
              ) : (
                "Harga langganan aktif setelah lab Anda memesan tiga kali."
              )}
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}

/* ---------- Profil lab ---------- */

interface ProfileState {
  accountType: "lab" | "klinik";
  orgName: string;
  picName: string;
  phone: string;
  email: string;
  cityZone: string;
  address: string;
}
type ProfileField = keyof ProfileState;

const PROFILE_ID: Record<ProfileField, string> = {
  accountType: "akun-jenis-lab",
  orgName: "akun-nama",
  picName: "akun-pj",
  phone: "akun-wa",
  email: "akun-email",
  cityZone: "akun-zona",
  address: "akun-alamat",
};

const toProfile = (u: User): ProfileState => ({
  accountType: u.accountType,
  orgName: u.orgName,
  picName: u.picName,
  phone: formatPhone(u.phone),
  email: u.email,
  cityZone: u.cityZone,
  address: u.address ?? "",
});

/** Bentuk yang dibandingkan untuk tahu apakah ada perubahan (spasi, huruf besar email, dan format nomor diabaikan). */
const normalized = (f: ProfileState) =>
  JSON.stringify([
    f.accountType,
    f.orgName.trim(),
    f.picName.trim(),
    normalizePhone(f.phone),
    f.email.trim().toLowerCase(),
    f.cityZone,
    f.address.trim(),
  ]);

/** Pesan galat server menjadi galat di kolom yang bersangkutan. */
function profileFieldOf(message: string): ProfileField | null {
  const m = message.toLowerCase();
  if (m.includes("email")) return "email";
  if (m.includes("whatsapp")) return "phone";
  if (m.includes("penanggung jawab")) return "picName";
  if (m.includes("nama lab")) return "orgName";
  if (m.includes("zona")) return "cityZone";
  if (m.includes("jenis usaha")) return "accountType";
  if (m.includes("alamat")) return "address";
  return null;
}

function ProfileForm({ user }: { user: User }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [form, setForm] = useState<ProfileState>(() => toProfile(user));
  const [fieldError, setFieldError] = useState<{ field: ProfileField; message: string } | null>(null);

  const initial = toProfile(user);
  const dirty = normalized(form) !== normalized(initial);
  // Zona lama di luar daftar (mis. akun dari data awal) tetap bisa dipilih
  const zones = [...new Set([user.cityZone, form.cityZone].filter((z) => z && !ZONES.includes(z))), ...ZONES];

  const save = useMutation({
    mutationFn: (body: ProfileState) => api.patch<{ user: User }>("/me", body),
    onSuccess: ({ user: updated }) => {
      qc.setQueryData(["me"], updated);
      setForm(toProfile(updated));
      setFieldError(null);
      // Nama lab dipakai di beranda dan ringkasan lain
      void qc.invalidateQueries({ queryKey: ["home"] });
      toast("Profil lab disimpan");
    },
    onError: (err) => {
      const field = profileFieldOf(err.message);
      setFieldError(field ? { field, message: err.message } : null);
    },
  });

  // Fokus ke kolom yang ditolak server
  useEffect(() => {
    if (fieldError) document.getElementById(PROFILE_ID[fieldError.field])?.focus();
  }, [fieldError]);

  // Peringatkan bila halaman ditutup atau dimuat ulang saat ada perubahan yang belum disimpan
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = <K extends ProfileField>(key: K, value: ProfileState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (fieldError?.field === key) setFieldError(null);
    if (save.isError) save.reset();
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (save.isPending || !dirty) return;
    setFieldError(null);
    save.mutate({
      ...form,
      orgName: form.orgName.trim(),
      picName: form.picName.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
    });
  };

  const reset = () => {
    setForm(initial);
    setFieldError(null);
    save.reset();
  };

  const err = (f: ProfileField) => (fieldError?.field === f ? fieldError.message : undefined);
  const invalid = (f: ProfileField) =>
    fieldError?.field === f ? { "aria-invalid": true as const, "aria-describedby": `${PROFILE_ID[f]}-error` } : {};
  const formError = save.isError && !fieldError ? save.error.message : null;
  const isKlinik = form.accountType === "klinik";

  return (
    <form className="panel acc-card" onSubmit={onSubmit} aria-labelledby="profil-lab">
      <div className="acc-card__head">
        <h2 id="profil-lab">Profil lab</h2>
        <p>Perubahan berlaku untuk pesanan berikutnya. Pesanan yang sudah dibuat tetap memakai data lama.</p>
      </div>

      <div className="acc-card__fields">
        <fieldset className="field">
          <legend className="field__label">Jenis usaha</legend>
          <div className="choices">
            <label className="choice">
              <input
                id={PROFILE_ID.accountType}
                type="radio"
                name="jenis"
                value="lab"
                checked={!isKlinik}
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
          <FieldError id={`${PROFILE_ID.accountType}-error`} message={err("accountType")} />
        </fieldset>

        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor={PROFILE_ID.orgName}>
              {isKlinik ? "Nama klinik" : "Nama laboratorium"}
            </label>
            <div className="input">
              <input
                id={PROFILE_ID.orgName}
                name="orgName"
                type="text"
                autoComplete="organization"
                minLength={3}
                maxLength={120}
                value={form.orgName}
                onChange={(e) => set("orgName", e.target.value)}
                {...invalid("orgName")}
                required
              />
            </div>
            <FieldError id={`${PROFILE_ID.orgName}-error`} message={err("orgName")} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor={PROFILE_ID.picName}>
              Nama penanggung jawab
            </label>
            <div className="input">
              <input
                id={PROFILE_ID.picName}
                name="picName"
                type="text"
                autoComplete="name"
                minLength={3}
                maxLength={120}
                value={form.picName}
                onChange={(e) => set("picName", e.target.value)}
                {...invalid("picName")}
                required
              />
            </div>
            <FieldError id={`${PROFILE_ID.picName}-error`} message={err("picName")} />
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor={PROFILE_ID.phone}>
              Nomor WhatsApp
            </label>
            <div className="input">
              <input
                id={PROFILE_ID.phone}
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="0812 3456 7890"
                pattern="[0-9 +\-]{10,20}"
                title="Nomor WhatsApp, mis. 0812 3456 7890"
                value={form.phone}
                onChange={(e) => set("phone", e.target.value)}
                onBlur={() => {
                  const n = normalizePhone(form.phone);
                  if (/^08\d{8,12}$/.test(n)) set("phone", formatPhone(n));
                }}
                {...invalid("phone")}
                required
              />
            </div>
            <FieldError id={`${PROFILE_ID.phone}-error`} message={err("phone")} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor={PROFILE_ID.email}>
              Email
            </label>
            <div className="input">
              <input
                id={PROFILE_ID.email}
                name="email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
                {...invalid("email")}
                required
              />
            </div>
            <FieldError id={`${PROFILE_ID.email}-error`} message={err("email")} />
          </div>
        </div>

        <div className="field">
          <label className="field__label" htmlFor={PROFILE_ID.cityZone}>
            Kota dan zona ongkir
          </label>
          <div className="input input--select">
            <select
              id={PROFILE_ID.cityZone}
              name="cityZone"
              value={form.cityZone}
              onChange={(e) => set("cityZone", e.target.value)}
              {...invalid("cityZone")}
              required
            >
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
            <img src="/icons/chev-down.svg" width={16} height={16} alt="" />
          </div>
          <FieldError id={`${PROFILE_ID.cityZone}-error`} message={err("cityZone")} />
        </div>

        <div className="field">
          <label className="field__label" htmlFor={PROFILE_ID.address}>
            Alamat utama <span className="field__opt">(dipakai otomatis saat checkout)</span>
          </label>
          <div className="input input--area">
            <textarea
              id={PROFILE_ID.address}
              name="address"
              rows={2}
              maxLength={255}
              autoComplete="street-address"
              placeholder="Nama jalan, nomor, kecamatan, kode pos"
              value={form.address}
              onChange={(e) => set("address", e.target.value)}
              {...invalid("address")}
            />
          </div>
          <FieldError id={`${PROFILE_ID.address}-error`} message={err("address")} />
        </div>

        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}
      </div>

      <div className="acc-card__foot">
        <p className={"acc-card__state" + (dirty ? " is-dirty" : "")} aria-live="polite">
          {dirty ? "Ada perubahan yang belum disimpan." : "Semua perubahan sudah tersimpan."}
        </p>
        <button className="btn btn--secondary" type="button" onClick={reset} disabled={!dirty || save.isPending}>
          Batal
        </button>
        <button className="btn btn--primary" type="submit" disabled={!dirty || save.isPending} aria-busy={save.isPending || undefined}>
          {save.isPending ? "Menyimpan..." : "Simpan perubahan"}
        </button>
      </div>
    </form>
  );
}

/* ---------- Kata sandi ---------- */

const STRENGTH = ["Terlalu pendek", "Lemah", "Lemah", "Sedang", "Kuat", "Sangat kuat"];

/** Skor 0 sampai 5, sama dengan meter di halaman Daftar. */
function strengthScore(v: string) {
  if (v.length < 8) return 0;
  let score = 1;
  if (/[a-z]/i.test(v)) score++;
  if (/\d/.test(v)) score++;
  if (/[a-z]/.test(v) && /[A-Z]/.test(v)) score++;
  if (/[^a-z0-9]/i.test(v) || v.length >= 14) score++;
  return score;
}

type PasswordField = "current" | "next" | "confirm";
const PASSWORD_ID: Record<PasswordField, string> = { current: "sandi-sekarang", next: "sandi-baru", confirm: "sandi-ulang" };

function PasswordForm({ email }: { email: string }) {
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [fieldError, setFieldError] = useState<{ field: PasswordField; message: string } | null>(null);

  const change = useMutation({
    mutationFn: () => api.post<{ ok: true }>("/me/password", { currentPassword: current, newPassword: next }),
    onSuccess: () => {
      setCurrent("");
      setNext("");
      setConfirm("");
      setConfirmTouched(false);
      setFieldError(null);
      toast("Kata sandi diganti. Perangkat lain sudah dikeluarkan.");
    },
    onError: (err) => {
      const m = err.message.toLowerCase();
      const field: PasswordField | null = m.includes("saat ini") ? "current" : m.includes("kata sandi") ? "next" : null;
      setFieldError(field ? { field, message: err.message } : null);
    },
  });

  useEffect(() => {
    if (fieldError) document.getElementById(PASSWORD_ID[fieldError.field])?.focus();
  }, [fieldError]);

  const mismatch = confirm !== "" && confirm !== next;
  const showMismatch = mismatch && (confirmTouched || confirm.length >= next.length);

  const clear = (f: PasswordField) => {
    if (fieldError?.field === f) setFieldError(null);
    if (change.isError) change.reset();
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (change.isPending) return;
    if (next !== confirm) {
      setConfirmTouched(true);
      setFieldError({ field: "confirm", message: "Konfirmasi kata sandi belum sama dengan kata sandi baru." });
      return;
    }
    if (next === current) {
      setFieldError({ field: "next", message: "Kata sandi baru harus berbeda dari yang sekarang." });
      return;
    }
    setFieldError(null);
    change.mutate();
  };

  const score = strengthScore(next);
  const err = (f: PasswordField) =>
    fieldError?.field === f ? fieldError.message : f === "confirm" && showMismatch ? "Konfirmasi kata sandi belum sama." : undefined;
  const describedBy = (f: PasswordField, extra?: string) => [extra, err(f) ? `${PASSWORD_ID[f]}-error` : ""].filter(Boolean).join(" ") || undefined;
  const formError = change.isError && !fieldError ? change.error.message : null;

  return (
    <form className="panel acc-card" onSubmit={onSubmit} aria-labelledby="kata-sandi">
      <div className="acc-card__head">
        <h2 id="kata-sandi">Kata sandi</h2>
        <p>Setelah diganti, akun ini otomatis keluar di perangkat lain. Perangkat ini tetap masuk.</p>
      </div>
      <div className="acc-card__fields">
        {/* Bantu pengelola kata sandi mengenali akun yang sedang diubah */}
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
        <div className="field">
          <label className="field__label" htmlFor={PASSWORD_ID.current}>
            Kata sandi saat ini
          </label>
          <PasswordInput
            id={PASSWORD_ID.current}
            name="currentPassword"
            autoComplete="current-password"
            value={current}
            onChange={(e) => {
              setCurrent(e.target.value);
              clear("current");
            }}
            aria-invalid={fieldError?.field === "current" || undefined}
            aria-describedby={describedBy("current")}
            required
          />
          <FieldError id={`${PASSWORD_ID.current}-error`} message={err("current")} />
        </div>

        <div className="field-row">
          <div className="field">
            <label className="field__label" htmlFor={PASSWORD_ID.next}>
              Kata sandi baru
            </label>
            <PasswordInput
              id={PASSWORD_ID.next}
              name="newPassword"
              autoComplete="new-password"
              placeholder="Minimal 8 karakter"
              minLength={8}
              pattern="(?=.*[A-Za-z])(?=.*[0-9]).{8,}"
              title="Minimal 8 karakter, gabungan huruf dan angka"
              value={next}
              onChange={(e) => {
                setNext(e.target.value);
                clear("next");
              }}
              aria-invalid={fieldError?.field === "next" || undefined}
              aria-describedby={describedBy("next", "sandi-baru-hint")}
              required
            />
            <p className="strength" id="sandi-baru-hint">
              <span className="meter" data-level={score >= 3 ? "ok" : "low"} aria-hidden="true">
                {[0, 1, 2, 3, 4].map((i) => (
                  <i key={i} className={i < score ? "on" : undefined} />
                ))}
              </span>
              <span className="strength__label" aria-live="polite">
                {next ? STRENGTH[score] : ""}
              </span>
              <span className="strength__hint">Minimal 8 karakter, gabungan huruf dan angka</span>
            </p>
            <FieldError id={`${PASSWORD_ID.next}-error`} message={err("next")} />
          </div>
          <div className="field">
            <label className="field__label" htmlFor={PASSWORD_ID.confirm}>
              Ulangi kata sandi baru
            </label>
            <PasswordInput
              id={PASSWORD_ID.confirm}
              name="confirmPassword"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => {
                setConfirm(e.target.value);
                clear("confirm");
              }}
              onBlur={() => setConfirmTouched(true)}
              aria-invalid={!!err("confirm") || undefined}
              aria-describedby={describedBy("confirm")}
              required
            />
            {!err("confirm") && confirm && confirm === next && (
              <p className="acc-match">
                <Icon name="check-green" size={14} />
                Sudah sama
              </p>
            )}
            <FieldError id={`${PASSWORD_ID.confirm}-error`} message={err("confirm")} />
          </div>
        </div>

        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}
      </div>
      <div className="acc-card__foot">
        <p className="acc-card__state">Kata sandi tidak pernah dikirim lewat WhatsApp atau email.</p>
        <button className="btn btn--primary" type="submit" disabled={change.isPending} aria-busy={change.isPending || undefined}>
          {change.isPending ? "Mengganti..." : "Ganti kata sandi"}
        </button>
      </div>
    </form>
  );
}

/* ---------- Keluar ---------- */

function SignOut({ user }: { user: User }) {
  const logout = useLogout();
  return (
    <section className="panel acc-out" aria-labelledby="keluar">
      <h2 id="keluar">Keluar</h2>
      <p>
        Anda masuk sebagai <strong>{user.email}</strong>. Keranjang tetap tersimpan di akun dan muncul lagi saat Anda masuk.
      </p>
      <button
        className="btn btn--secondary btn--block"
        type="button"
        onClick={() => logout.mutate()}
        disabled={logout.isPending}
        aria-busy={logout.isPending || undefined}
      >
        {logout.isPending ? "Keluar..." : "Keluar dari akun"}
      </button>
      {logout.isError && (
        <p className="form-error" role="alert">
          {logout.error.message}
        </p>
      )}
    </section>
  );
}
