import { useMutation, useQuery } from "@tanstack/react-query";
import { useId, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { useToast } from "../../components/Toast";
import { LoadState } from "../../components/ui";
import { api } from "../../lib/api";
import { rupiah } from "../../lib/format";
import { focusFirstError, sendForm, type AdminCategory, type AdminProductDetail, useRefreshCatalog } from "./catalog";
import { Dialog } from "./Dialog";
import { appendPhoto, emptyPhoto, PhotoField, type PhotoValue } from "./PhotoField";

/** Form tambah/ubah produk di panel samping (drawer). Field dan aturan sama dengan productSchema di server. */

export const PRODUCT_PREVIEWS = [
  { label: "Kartu produk", width: 310, height: 180 },
  { label: "Thumbnail", width: 68, height: 68 },
];

const MAX_USES = 12;
const MAX_SPECS = 20;

interface SpecRow {
  key: number;
  label: string;
  value: string;
}

interface FormState {
  code: string;
  name: string;
  shortName: string;
  brand: string;
  categoryId: string;
  typeLabel: string;
  price: string;
  subscriberPrice: string;
  unit: string;
  stock: string;
  restockDate: string;
  preorder: boolean;
  isActive: boolean;
  headline: string;
  description: string;
  uses: string[];
  specs: SpecRow[];
  photo: PhotoValue;
}

type Errors = Partial<Record<string, string>>;

let specKey = 1;
const specRow = (label = "", value = ""): SpecRow => ({ key: specKey++, label, value });

function toState(p: AdminProductDetail | null, defaultCategory: number | undefined): FormState {
  if (!p) {
    return {
      code: "",
      name: "",
      shortName: "",
      brand: "",
      categoryId: defaultCategory ? String(defaultCategory) : "",
      typeLabel: "",
      price: "",
      subscriberPrice: "",
      unit: "",
      stock: "0",
      restockDate: "",
      preorder: false,
      isActive: true,
      headline: "",
      description: "",
      uses: [],
      specs: [specRow()],
      photo: emptyPhoto(),
    };
  }
  return {
    code: p.code,
    name: p.name,
    shortName: p.shortName,
    brand: p.brand,
    categoryId: String(p.categoryId),
    typeLabel: p.typeLabel ?? "",
    price: String(p.price),
    subscriberPrice: p.subscriberPrice != null ? String(p.subscriberPrice) : "",
    unit: p.unit,
    stock: String(p.stock),
    restockDate: p.restockDate ?? "",
    preorder: p.preorder,
    isActive: p.isActive,
    headline: p.headline ?? "",
    description: p.description ?? "",
    uses: [...(p.uses ?? [])],
    specs: (p.specs ?? []).map(([l, v]) => specRow(l, v)),
    photo: { ...p.photo, file: null },
  };
}

const isInt = (s: string) => /^\d+$/.test(s.trim());

/** Validasi klien, sama dengan aturan server. Kunci galat = nama field (spec-<key>-label untuk baris spesifikasi). */
function validate(f: FormState): Errors {
  const e: Errors = {};
  const len = (s: string) => s.trim().length;
  if (!/^[A-Z0-9][A-Z0-9-]{2,19}$/.test(f.code.trim().toUpperCase())) e.code = "Kode 3 sampai 20 karakter: huruf besar, angka, dan tanda hubung.";
  if (len(f.name) < 3) e.name = "Nama produk minimal 3 huruf.";
  else if (len(f.name) > 160) e.name = "Nama produk maksimal 160 karakter.";
  if (len(f.shortName) < 3) e.shortName = "Nama ringkas minimal 3 huruf.";
  else if (len(f.shortName) > 120) e.shortName = "Nama ringkas maksimal 120 karakter.";
  if (len(f.brand) < 2) e.brand = "Isi merek.";
  else if (len(f.brand) > 60) e.brand = "Merek maksimal 60 karakter.";
  if (!f.categoryId) e.categoryId = "Pilih kategori.";
  if (len(f.typeLabel) > 60) e.typeLabel = "Jenis maksimal 60 karakter.";

  if (!isInt(f.price) || Number(f.price) < 1) e.price = "Harga harus angka rupiah, minimal 1.";
  if (f.subscriberPrice.trim()) {
    if (!isInt(f.subscriberPrice)) e.subscriberPrice = "Harga langganan harus angka rupiah.";
    else if (!e.price && Number(f.subscriberPrice) >= Number(f.price)) e.subscriberPrice = "Harga langganan harus lebih murah dari harga biasa.";
  }
  if (len(f.unit) < 1) e.unit = "Isi satuan, mis. ember atau kotak.";
  else if (len(f.unit) > 20) e.unit = "Satuan maksimal 20 karakter.";
  if (!isInt(f.stock) || Number(f.stock) > 100000) e.stock = "Stok harus angka 0 sampai 100.000.";
  if (f.restockDate && !/^\d{4}-\d{2}-\d{2}$/.test(f.restockDate)) e.restockDate = "Tanggal masuk tidak valid.";

  if (len(f.headline) > 160) e.headline = "Judul singkat maksimal 160 karakter.";
  if (len(f.description) < 10) e.description = "Deskripsi minimal 10 karakter.";
  else if (len(f.description) > 3000) e.description = "Deskripsi maksimal 3000 karakter.";
  if (f.uses.length > MAX_USES) e.uses = `Maksimal ${MAX_USES} kegunaan.`;

  const specs = f.specs.filter((s) => s.label.trim() || s.value.trim());
  if (specs.length > MAX_SPECS) e.specs = `Maksimal ${MAX_SPECS} baris spesifikasi.`;
  for (const s of specs) {
    if (!s.label.trim()) e[`spec-${s.key}-label`] = "Isi label.";
    else if (len(s.label) > 60) e[`spec-${s.key}-label`] = "Label maksimal 60 karakter.";
    if (!s.value.trim()) e[`spec-${s.key}-value`] = "Isi nilai.";
    else if (len(s.value) > 120) e[`spec-${s.key}-value`] = "Nilai maksimal 120 karakter.";
  }
  if (!f.photo.src) e.photo = "Unggah foto produk atau pilih foto yang tersedia.";
  return e;
}

function toFormData(f: FormState) {
  const fd = new FormData();
  fd.append("code", f.code.trim().toUpperCase());
  fd.append("name", f.name.trim());
  fd.append("shortName", f.shortName.trim());
  fd.append("brand", f.brand.trim());
  fd.append("categoryId", f.categoryId);
  fd.append("typeLabel", f.typeLabel.trim());
  fd.append("price", f.price.trim());
  fd.append("subscriberPrice", f.subscriberPrice.trim());
  fd.append("unit", f.unit.trim());
  fd.append("stock", f.stock.trim());
  fd.append("restockDate", Number(f.stock) === 0 ? f.restockDate : "");
  fd.append("preorder", String(f.preorder));
  fd.append("isActive", String(f.isActive));
  fd.append("headline", f.headline.trim());
  fd.append("description", f.description.trim());
  fd.append("uses", JSON.stringify(f.uses));
  fd.append(
    "specs",
    JSON.stringify(f.specs.filter((s) => s.label.trim() || s.value.trim()).map((s) => [s.label.trim(), s.value.trim()])),
  );
  appendPhoto(fd, f.photo);
  return fd;
}

/** Drawer produk: memuat detail lengkap dulu bila mengubah. */
export function ProductDrawer({ productId, onClose, defaultCategory }: { productId: number | null; onClose: () => void; defaultCategory?: number }) {
  const detail = useQuery({
    queryKey: ["admin", "product", productId],
    queryFn: () => api.get<{ product: AdminProductDetail }>(`/admin/products/${productId}`).then((d) => d.product),
    enabled: productId != null,
    gcTime: 0,
  });
  const categories = useQuery({
    queryKey: ["admin", "categories"],
    queryFn: () => api.get<{ categories: AdminCategory[] }>("/admin/categories").then((d) => d.categories),
  });

  const ready = categories.data && (productId == null || detail.data);
  const title = productId == null ? "Tambah produk" : `Ubah ${detail.data?.shortName ?? "produk"}`;

  if (!ready) {
    return (
      <Dialog title={title} variant="drawer" onClose={onClose}>
        <div className="gd-dialog__body">
          <LoadState error={detail.error ?? categories.error} label="Memuat data produk" />
        </div>
      </Dialog>
    );
  }
  return <ProductForm product={productId == null ? null : detail.data!} categories={categories.data} defaultCategory={defaultCategory} onClose={onClose} />;
}

function ProductForm({
  product,
  categories,
  defaultCategory,
  onClose,
}: {
  product: AdminProductDetail | null;
  categories: AdminCategory[];
  defaultCategory?: number;
  onClose: () => void;
}) {
  const id = useId();
  const toast = useToast();
  const refresh = useRefreshCatalog();
  const formRef = useRef<HTMLFormElement>(null);
  const [f, setF] = useState<FormState>(() => toState(product, defaultCategory));
  const [errors, setErrors] = useState<Errors>({});
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    const next = { ...f, [k]: v };
    setF(next);
    if (submitted) setErrors(validate(next));
  };

  const save = useMutation({
    mutationFn: () =>
      product
        ? sendForm<{ product: AdminProductDetail }>("PUT", `/admin/products/${product.id}`, toFormData(f))
        : sendForm<{ product: AdminProductDetail }>("POST", "/admin/products", toFormData(f)),
    onSuccess: async (d) => {
      toast(product ? `${d.product.shortName} disimpan` : `${d.product.shortName} ditambahkan ke katalog`);
      onClose();
      await refresh();
    },
    onError: (err) => {
      setServerError(err.message);
      if (/^Kode /.test(err.message)) setErrors((e) => ({ ...e, code: err.message }));
    },
  });

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (save.isPending) return;
    setSubmitted(true);
    setServerError(null);
    const errs = validate(f);
    setErrors(errs);
    if (Object.keys(errs).length) {
      requestAnimationFrame(() => {
        if (errs.photo && Object.keys(errs).length === 1) formRef.current?.querySelector<HTMLElement>("[data-photo-input]")?.focus();
        else focusFirstError(formRef.current);
      });
      return;
    }
    save.mutate();
  };

  const errCount = Object.keys(errors).length;
  const stockZero = isInt(f.stock) && Number(f.stock) === 0;
  const formId = `${id}-form`;

  /** Atribut aksesibilitas untuk kontrol berlabel `name`. */
  const ctl = (name: string) => ({
    id: `${id}-${name}`,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": [errors[name] ? `${id}-${name}-err` : "", `${id}-${name}-hint`].join(" ").trim() || undefined,
  });

  const field = (name: string, label: ReactNode, control: ReactNode, opts: { hint?: ReactNode; optional?: boolean; className?: string } = {}) => (
    <div className={"gd-field " + (opts.className ?? "")}>
      <label className="gd-field__label" htmlFor={`${id}-${name}`}>
        {label}
        {opts.optional && <span className="gd-field__opt">opsional</span>}
      </label>
      {control}
      {opts.hint && (
        <p className="gd-field__hint" id={`${id}-${name}-hint`}>
          {opts.hint}
        </p>
      )}
      {errors[name] && (
        <p className="gd-field__error" id={`${id}-${name}-err`}>
          {errors[name]}
        </p>
      )}
    </div>
  );

  const price = Number(f.price);
  const sub = Number(f.subscriberPrice);
  const saving = isInt(f.price) && isInt(f.subscriberPrice) && sub < price && price > 0 ? Math.round(((price - sub) / price) * 100) : null;

  return (
    <Dialog
      title={product ? `Ubah ${product.shortName}` : "Tambah produk"}
      description={
        product ? (
          <>
            <span className="mono">{product.code}</span>, {product.orderLines > 0 ? `${product.orderLines} baris pesanan, terjual ${product.unitsSold} ${product.unit}` : "belum pernah dipesan"}
          </>
        ) : (
          "Produk baru langsung tampil di katalog bila status Tampil di toko dicentang."
        )
      }
      variant="drawer"
      onClose={onClose}
      busy={save.isPending}
      footer={
        <div className="gd-dialog__foot gd-dialog__foot--form">
          {serverError ? (
            <p className="form-error" role="alert">
              {serverError}
            </p>
          ) : (
            submitted &&
            errCount > 0 && (
              <p className="gd-foot-error" role="alert">
                {errCount === 1 ? "Ada 1 isian yang perlu diperbaiki." : `Ada ${errCount} isian yang perlu diperbaiki.`}
              </p>
            )
          )}
          <div className="gd-dialog__btns">
            <button type="button" className="btn btn--secondary" onClick={onClose} disabled={save.isPending}>
              Batal
            </button>
            <button type="submit" form={formId} className="btn btn--primary" disabled={save.isPending} aria-busy={save.isPending}>
              {save.isPending ? "Menyimpan" : product ? "Simpan perubahan" : "Tambah produk"}
            </button>
          </div>
        </div>
      }
    >
      <form id={formId} ref={formRef} className="gd-dialog__body gd-form" onSubmit={onSubmit} noValidate>
        {/* ---------- Identitas ---------- */}
        <fieldset className="gd-fieldset">
          <legend className="gd-fieldset__legend">Identitas</legend>
          <div className="gd-grid">
            {field(
              "code",
              "Kode produk",
              <input
                {...ctl("code")}
                className="gd-ctl mono"
                data-autofocus
                required
                pattern="[A-Z0-9][A-Z0-9\-]{2,19}"
                minLength={3}
                maxLength={20}
                autoComplete="off"
                spellCheck={false}
                placeholder="GP-IV-5G"
                value={f.code}
                onChange={(e) => set("code", e.target.value.toUpperCase().replace(/\s+/g, "-"))}
              />,
              { hint: "Huruf besar, angka, dan tanda hubung. Dipakai di alamat /produk/kode." },
            )}
            {field(
              "categoryId",
              "Kategori",
              <select {...ctl("categoryId")} className="gd-ctl" required value={f.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
                <option value="">Pilih kategori</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>,
            )}
            {field(
              "name",
              "Nama lengkap",
              <input {...ctl("name")} className="gd-ctl" required minLength={3} maxLength={160} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="Gips Tipe IV Die Stone 5 kg, Golden" />,
              { className: "gd-field--wide" },
            )}
            {field(
              "shortName",
              "Nama ringkas",
              <input {...ctl("shortName")} className="gd-ctl" required minLength={3} maxLength={120} value={f.shortName} onChange={(e) => set("shortName", e.target.value)} placeholder="Gipsona Tipe IV Golden" />,
              { hint: "Untuk keranjang, faktur, dan notifikasi." },
            )}
            {field(
              "brand",
              "Merek",
              <input {...ctl("brand")} className="gd-ctl" required minLength={2} maxLength={60} value={f.brand} onChange={(e) => set("brand", e.target.value)} placeholder="Gipsona" />,
            )}
            {field(
              "typeLabel",
              "Jenis",
              <input {...ctl("typeLabel")} className="gd-ctl" maxLength={60} value={f.typeLabel} onChange={(e) => set("typeLabel", e.target.value)} placeholder="Tipe IV" />,
              { optional: true, hint: "Muncul sebagai saringan Jenis di katalog." },
            )}
            <div className="gd-field gd-field--check">
              <label className="gd-check">
                <input type="checkbox" checked={f.isActive} onChange={(e) => set("isActive", e.target.checked)} />
                <span>
                  <strong>Tampil di toko</strong>
                  <span>Bila tidak dicentang, produk diarsipkan: tidak muncul di katalog, tetap ada di riwayat pesanan.</span>
                </span>
              </label>
            </div>
          </div>
        </fieldset>

        {/* ---------- Harga & stok ---------- */}
        <fieldset className="gd-fieldset">
          <legend className="gd-fieldset__legend">Harga dan stok</legend>
          <div className="gd-grid">
            {field(
              "price",
              "Harga biasa",
              <span className="gd-input gd-input--block">
                <span aria-hidden="true">Rp</span>
                <input {...ctl("price")} type="number" inputMode="numeric" required min={1} step={1} value={f.price} onChange={(e) => set("price", e.target.value)} />
              </span>,
              { hint: price > 0 ? `${rupiah(price)} per ${f.unit.trim() || "satuan"}` : undefined },
            )}
            {field(
              "subscriberPrice",
              "Harga langganan",
              <span className="gd-input gd-input--block">
                <span aria-hidden="true">Rp</span>
                <input
                  {...ctl("subscriberPrice")}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={price > 1 ? price - 1 : undefined}
                  step={1}
                  value={f.subscriberPrice}
                  onChange={(e) => set("subscriberPrice", e.target.value)}
                />
              </span>,
              { optional: true, hint: saving != null ? `Hemat ${saving}% untuk lab langganan.` : "Harus lebih murah dari harga biasa." },
            )}
            {field(
              "unit",
              "Satuan",
              <input {...ctl("unit")} className="gd-ctl" required maxLength={20} value={f.unit} onChange={(e) => set("unit", e.target.value)} placeholder="ember" />,
              { hint: "Mis. ember, kotak, sak, pak." },
            )}
            {field(
              "stock",
              "Stok di gudang",
              <span className="gd-input gd-input--block">
                <input {...ctl("stock")} type="number" inputMode="numeric" required min={0} max={100000} step={1} value={f.stock} onChange={(e) => set("stock", e.target.value)} />
                <span aria-hidden="true">{f.unit.trim()}</span>
              </span>,
            )}
            {stockZero &&
              field(
                "restockDate",
                "Tanggal masuk lagi",
                <span className="gd-input gd-input--block">
                  <input {...ctl("restockDate")} type="date" value={f.restockDate} onChange={(e) => set("restockDate", e.target.value)} />
                </span>,
                { optional: true, hint: "Ditampilkan sebagai Habis, masuk tanggal ini." },
              )}
            <div className="gd-field gd-field--check">
              <label className="gd-check">
                <input type="checkbox" checked={f.preorder} onChange={(e) => set("preorder", e.target.checked)} />
                <span>
                  <strong>Bisa pre-order</strong>
                  <span>Muncul di saringan Ketersediaan: Pre-order.</span>
                </span>
              </label>
            </div>
          </div>
        </fieldset>

        {/* ---------- Konten ---------- */}
        <fieldset className="gd-fieldset">
          <legend className="gd-fieldset__legend">Konten halaman produk</legend>
          <div className="gd-grid">
            {field(
              "headline",
              "Judul singkat",
              <input {...ctl("headline")} className="gd-ctl" maxLength={160} value={f.headline} onChange={(e) => set("headline", e.target.value)} placeholder="Die stone kuat untuk crown dan bridge" />,
              { optional: true, className: "gd-field--wide", hint: `${f.headline.trim().length}/160` },
            )}
            {field(
              "description",
              "Deskripsi",
              <textarea {...ctl("description")} className="gd-ctl" required minLength={10} maxLength={3000} rows={5} value={f.description} onChange={(e) => set("description", e.target.value)} />,
              { className: "gd-field--wide", hint: `${f.description.trim().length}/3000, minimal 10 karakter.` },
            )}
            <UsesField id={`${id}-uses`} uses={f.uses} onChange={(v) => set("uses", v)} error={errors.uses} />
            <SpecsField id={`${id}-specs`} specs={f.specs} onChange={(v) => set("specs", v)} errors={errors} />
          </div>
        </fieldset>

        {/* ---------- Foto ---------- */}
        <PhotoField value={f.photo} onChange={(v) => set("photo", v)} previews={PRODUCT_PREVIEWS} error={errors.photo} label="Foto produk" kind="produk" />
      </form>
    </Dialog>
  );
}

/** Kegunaan sebagai chip: ketik lalu Enter (atau tempel beberapa baris sekaligus). */
function UsesField({ id, uses, onChange, error }: { id: string; uses: string[]; onChange: (v: string[]) => void; error?: string }) {
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const add = (items: string[]) => {
    const next = [...uses];
    let msg: string | null = null;
    for (const raw of items) {
      const v = raw.trim().replace(/\s+/g, " ");
      if (!v) continue;
      if (v.length > 80) {
        msg = "Satu kegunaan maksimal 80 karakter.";
        continue;
      }
      if (next.some((u) => u.toLowerCase() === v.toLowerCase())) {
        msg = `"${v}" sudah ada.`;
        continue;
      }
      if (next.length >= MAX_USES) {
        msg = `Maksimal ${MAX_USES} kegunaan.`;
        break;
      }
      next.push(v);
    }
    setNote(msg);
    if (next.length !== uses.length) onChange(next);
    return msg == null;
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (add([draft])) setDraft("");
    } else if (e.key === "Backspace" && !draft && uses.length) {
      onChange(uses.slice(0, -1));
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    if (!/[\n,]/.test(text)) return;
    e.preventDefault();
    add(text.split(/[\n,]/));
  };

  const remove = (i: number) => {
    onChange(uses.filter((_, j) => j !== i));
    inputRef.current?.focus();
  };

  return (
    <div className="gd-field gd-field--wide">
      <label className="gd-field__label" htmlFor={id}>
        Kegunaan
        <span className="gd-field__opt">
          {uses.length}/{MAX_USES}
        </span>
      </label>
      <div className="gd-chips">
        {uses.length > 0 && (
          <ul className="gd-chips__list" aria-label="Daftar kegunaan">
            {uses.map((u, i) => (
              <li key={u} className="gd-tag">
                <span>{u}</span>
                <button type="button" onClick={() => remove(i)} aria-label={`Hapus kegunaan ${u}`}>
                  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                    <path d="M3 3l6 6M9 3L3 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="gd-chips__add">
          <input
            ref={inputRef}
            id={id}
            className="gd-ctl"
            maxLength={80}
            value={draft}
            disabled={uses.length >= MAX_USES}
            placeholder={uses.length >= MAX_USES ? "Sudah 12 kegunaan" : "Mis. Model kerja crown"}
            aria-describedby={`${id}-hint`}
            aria-invalid={error ? true : undefined}
            onChange={(e) => {
              setDraft(e.target.value);
              setNote(null);
            }}
            onKeyDown={onKey}
            onPaste={onPaste}
          />
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => {
              if (add([draft])) setDraft("");
              inputRef.current?.focus();
            }}
            disabled={!draft.trim() || uses.length >= MAX_USES}
          >
            Tambah
          </button>
        </div>
      </div>
      <p className="gd-field__hint" id={`${id}-hint`}>
        Tekan Enter untuk menambah. Tempel beberapa baris untuk menambah sekaligus.
      </p>
      {(note || error) && (
        <p className="gd-field__error" role="alert">
          {note ?? error}
        </p>
      )}
    </div>
  );
}

/** Spesifikasi sebagai baris label/nilai yang bisa ditambah, dihapus, dan diurutkan. */
function SpecsField({ id, specs, onChange, errors }: { id: string; specs: SpecRow[]; onChange: (v: SpecRow[]) => void; errors: Errors }) {
  const listRef = useRef<HTMLOListElement>(null);
  const focusRow = (key: number, part: "label" | "up" | "down" = "label") =>
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-spec="${key}-${part}"]`)?.focus());

  const update = (key: number, patch: Partial<SpecRow>) => onChange(specs.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= specs.length) return;
    const next = [...specs];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
    const edge = (d === -1 && j === 0) || (d === 1 && j === specs.length - 1);
    focusRow(specs[i].key, edge ? (d === -1 ? "down" : "up") : d === -1 ? "up" : "down");
  };
  const remove = (i: number) => {
    const next = specs.filter((_, j) => j !== i);
    onChange(next);
    const target = next[Math.min(i, next.length - 1)];
    if (target) focusRow(target.key);
    else requestAnimationFrame(() => document.getElementById(`${id}-add`)?.focus());
  };
  const add = () => {
    const row = specRow();
    onChange([...specs, row]);
    focusRow(row.key);
  };

  return (
    <div className="gd-field gd-field--wide" role="group" aria-labelledby={`${id}-t`}>
      <span className="gd-field__label" id={`${id}-t`}>
        Spesifikasi
        <span className="gd-field__opt">
          {specs.filter((s) => s.label.trim() || s.value.trim()).length}/{MAX_SPECS} baris
        </span>
      </span>
      {specs.length > 0 && (
        <ol className="gd-specs" ref={listRef}>
          {specs.map((s, i) => {
            const le = errors[`spec-${s.key}-label`];
            const ve = errors[`spec-${s.key}-value`];
            return (
              <li key={s.key} className="gd-spec">
                <span className="gd-spec__no mono" aria-hidden="true">
                  {i + 1}
                </span>
                <div className="gd-spec__cell">
                  <input
                    className="gd-ctl"
                    data-spec={`${s.key}-label`}
                    aria-label={`Label baris ${i + 1}`}
                    aria-invalid={le ? true : undefined}
                    maxLength={60}
                    placeholder="Label, mis. Setting time"
                    value={s.label}
                    onChange={(e) => update(s.key, { label: e.target.value })}
                  />
                  {le && <span className="gd-field__error">{le}</span>}
                </div>
                <div className="gd-spec__cell">
                  <input
                    className="gd-ctl"
                    aria-label={`Nilai baris ${i + 1}`}
                    aria-invalid={ve ? true : undefined}
                    maxLength={120}
                    placeholder="Nilai, mis. 9 sampai 12 menit"
                    value={s.value}
                    onChange={(e) => update(s.key, { value: e.target.value })}
                  />
                  {ve && <span className="gd-field__error">{ve}</span>}
                </div>
                <div className="gd-spec__btns">
                  <button type="button" className="gd-icon-btn" data-spec={`${s.key}-up`} onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Naikkan baris ${i + 1}`}>
                    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                      <path d="M3.5 8.5L7 5l3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="gd-icon-btn"
                    data-spec={`${s.key}-down`}
                    onClick={() => move(i, 1)}
                    disabled={i === specs.length - 1}
                    aria-label={`Turunkan baris ${i + 1}`}
                  >
                    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                      <path d="M3.5 5.5L7 9l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  <button type="button" className="gd-icon-btn gd-icon-btn--danger" onClick={() => remove(i)} aria-label={`Hapus baris ${i + 1}`}>
                    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                      <path d="M4 4l6 6M10 4l-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <div>
        <button type="button" id={`${id}-add`} className="btn btn--secondary btn--sm" onClick={add} disabled={specs.length >= MAX_SPECS}>
          <img src="/icons/plus.svg" alt="" />
          Tambah baris
        </button>
      </div>
      {errors.specs && <p className="gd-field__error">{errors.specs}</p>}
    </div>
  );
}
