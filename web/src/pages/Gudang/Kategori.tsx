import { useMutation, useQuery } from "@tanstack/react-query";
import { useId, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useToast } from "../../components/Toast";
import { LoadState, ProductPhoto } from "../../components/ui";
import { api } from "../../lib/api";
import { focusFirstError, sendForm, slugify, type AdminCategory, type DeleteResult, useRefreshCatalog } from "./catalog";
import { ConfirmDialog, Dialog } from "./Dialog";
import { appendPhoto, emptyPhoto, PhotoField, type PhotoValue } from "./PhotoField";

/** Tab Kategori: daftar, tambah/ubah (nama, slug, deskripsi, urutan, foto dengan crop), hapus bila kosong. */

const CATEGORY_PREVIEWS = [
  { label: "Ikon di beranda", width: 52, height: 52 },
  { label: "Diperbesar", width: 140, height: 140 },
];

export function KategoriTab() {
  const [editing, setEditing] = useState<{ cat: AdminCategory | null } | null>(null);
  const [deleting, setDeleting] = useState<AdminCategory | null>(null);
  const list = useQuery({
    queryKey: ["admin", "categories"],
    queryFn: () => api.get<{ categories: AdminCategory[] }>("/admin/categories").then((d) => d.categories),
  });

  if (list.isPending || list.error) return <LoadState error={list.error} label="Memuat kategori" />;
  const cats = list.data;
  const nextOrder = cats.reduce((m, c) => Math.max(m, c.sortOrder), 0) + 1;

  return (
    <div className="gd-stack">
      <div className="gd-head">
        <p className="gd-head__note">
          <strong>{cats.length} kategori</strong>
          <span>, tampil di menu toko sesuai urutan.</span>
        </p>
        <button type="button" className="btn btn--primary" onClick={() => setEditing({ cat: null })}>
          <img src="/icons/plus-white.svg" alt="" />
          Tambah kategori
        </button>
      </div>

      {cats.length === 0 ? (
        <div className="panel gd-empty">
          <strong>Belum ada kategori</strong>
          <span>Tambahkan kategori dulu sebelum menambah produk.</span>
        </div>
      ) : (
        <div className="panel gd-table gd-table--cats">
          <div className="gd-thead" aria-hidden="true">
            <span>Urutan</span>
            <span>Kategori</span>
            <span>Alamat</span>
            <span>Produk</span>
            <span className="r">Aksi</span>
          </div>
          <ul className="gd-rows">
            {cats.map((c) => {
              const active = c.productCount - c.archivedCount;
              return (
                <li key={c.id} className="gd-row gd-cat">
                  <div className="gd-cell gd-cell--order">
                    <span className="gd-label">Urutan</span>
                    <span className="mono gd-order">{c.sortOrder}</span>
                  </div>
                  <div className="gd-cell gd-cell--cat">
                    <div className="gd-prod">
                      <ProductPhoto photo={c.photo} className="gd-prod__thumb" />
                      <div className="gd-prod__text">
                        <strong>{c.name}</strong>
                        {c.description && <span className="gd-sub gd-clamp">{c.description}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="gd-cell gd-cell--slug">
                    <span className="gd-label">Alamat</span>
                    <Link to={`/katalog/${c.slug}`} className="mono gd-slug">
                      /katalog/{c.slug}
                    </Link>
                  </div>
                  <div className="gd-cell gd-cell--count">
                    <span className="gd-label">Produk</span>
                    <span>
                      <strong>{c.productCount}</strong> produk
                    </span>
                    {c.archivedCount > 0 && (
                      <span className="gd-sub">
                        {active} tampil, {c.archivedCount} diarsipkan
                      </span>
                    )}
                  </div>
                  <div className="gd-cell gd-cell--act">
                    <div className="gd-actions">
                      <button type="button" className="btn btn--sm btn--secondary" onClick={() => setEditing({ cat: c })} aria-label={`Ubah kategori ${c.name}`}>
                        Ubah
                      </button>
                      <button type="button" className="btn btn--sm gd-btn-danger" onClick={() => setDeleting(c)} aria-label={`Hapus kategori ${c.name}`}>
                        Hapus
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="gd-foot">Kategori baru atau yang diganti namanya langsung muncul di menu atas toko. Kategori hanya bisa dihapus bila tidak berisi produk.</p>
        </div>
      )}

      {editing && <CategoryForm cat={editing.cat} nextOrder={nextOrder} taken={cats} onClose={() => setEditing(null)} />}
      {deleting && <DeleteCategory cat={deleting} onClose={() => setDeleting(null)} />}
    </div>
  );
}

type Errors = Partial<Record<"name" | "slug" | "description" | "sortOrder" | "photo", string>>;

function CategoryForm({ cat, nextOrder, taken, onClose }: { cat: AdminCategory | null; nextOrder: number; taken: AdminCategory[]; onClose: () => void }) {
  const id = useId();
  const toast = useToast();
  const refresh = useRefreshCatalog();
  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState(cat?.name ?? "");
  const [slug, setSlug] = useState(cat?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(!!cat);
  const [description, setDescription] = useState(cat?.description ?? "");
  const [sortOrder, setSortOrder] = useState(String(cat?.sortOrder ?? nextOrder));
  const [photo, setPhoto] = useState<PhotoValue>(cat ? { ...cat.photo, file: null } : emptyPhoto());
  const [errors, setErrors] = useState<Errors>({});
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const effSlug = slugTouched ? slug.trim().toLowerCase() : slugify(name);

  const validate = (v: { name: string; slug: string; description: string; sortOrder: string; photo: PhotoValue }): Errors => {
    const e: Errors = {};
    if (v.name.trim().length < 2) e.name = "Nama kategori minimal 2 huruf.";
    else if (v.name.trim().length > 80) e.name = "Nama kategori maksimal 80 karakter.";
    if (!/^[a-z0-9-]{2,40}$/.test(v.slug)) e.slug = "Slug 2 sampai 40 karakter: huruf kecil, angka, dan tanda hubung.";
    else if (taken.some((c) => c.slug === v.slug && c.id !== cat?.id)) e.slug = `Slug "${v.slug}" sudah dipakai kategori lain.`;
    if (v.description.trim().length > 255) e.description = "Deskripsi maksimal 255 karakter.";
    if (v.sortOrder.trim() && (!/^\d+$/.test(v.sortOrder.trim()) || Number(v.sortOrder) > 999)) e.sortOrder = "Urutan harus angka 0 sampai 999.";
    if (!v.photo.src) e.photo = "Unggah foto kategori atau pilih foto yang tersedia.";
    return e;
  };
  const current = { name, slug: effSlug, description, sortOrder, photo };
  const revalidate = (patch: Partial<typeof current>) => submitted && setErrors(validate({ ...current, ...patch, slug: patch.slug ?? (slugTouched ? current.slug : slugify(patch.name ?? name)) }));

  const save = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append("name", name.trim());
      fd.append("slug", effSlug);
      fd.append("description", description.trim());
      fd.append("sortOrder", sortOrder.trim());
      appendPhoto(fd, photo);
      return cat
        ? sendForm<{ category: AdminCategory }>("PUT", `/admin/categories/${cat.id}`, fd)
        : sendForm<{ category: AdminCategory }>("POST", "/admin/categories", fd);
    },
    onSuccess: async (d) => {
      toast(cat ? `Kategori ${d.category.name} disimpan` : `Kategori ${d.category.name} ditambahkan ke menu toko`);
      onClose();
      await refresh();
    },
    onError: (err) => {
      setServerError(err.message);
      if (/^Slug /.test(err.message)) setErrors((e) => ({ ...e, slug: err.message }));
    },
  });

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (save.isPending) return;
    setSubmitted(true);
    setServerError(null);
    const errs = validate(current);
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

  const formId = `${id}-form`;
  const a11y = (k: keyof Errors, hint = true) => ({
    id: `${id}-${k}`,
    "aria-invalid": errors[k] ? true : undefined,
    "aria-describedby": [errors[k] ? `${id}-${k}-err` : "", hint ? `${id}-${k}-hint` : ""].join(" ").trim() || undefined,
  });
  const err = (k: keyof Errors) =>
    errors[k] && (
      <p className="gd-field__error" id={`${id}-${k}-err`}>
        {errors[k]}
      </p>
    );

  return (
    <Dialog
      title={cat ? `Ubah kategori ${cat.name}` : "Tambah kategori"}
      description={cat ? `${cat.productCount} produk di kategori ini.` : "Kategori baru langsung muncul di menu atas toko."}
      variant="drawer"
      onClose={onClose}
      busy={save.isPending}
      footer={
        <div className="gd-dialog__foot gd-dialog__foot--form">
          {serverError && (
            <p className="form-error" role="alert">
              {serverError}
            </p>
          )}
          <div className="gd-dialog__btns">
            <button type="button" className="btn btn--secondary" onClick={onClose} disabled={save.isPending}>
              Batal
            </button>
            <button type="submit" form={formId} className="btn btn--primary" disabled={save.isPending} aria-busy={save.isPending}>
              {save.isPending ? "Menyimpan" : cat ? "Simpan perubahan" : "Tambah kategori"}
            </button>
          </div>
        </div>
      }
    >
      <form id={formId} ref={formRef} className="gd-dialog__body gd-form" onSubmit={onSubmit} noValidate>
        <fieldset className="gd-fieldset">
          <legend className="gd-fieldset__legend">Identitas</legend>
          <div className="gd-grid">
            <div className="gd-field">
              <label className="gd-field__label" htmlFor={`${id}-name`}>
                Nama kategori
              </label>
              <input
                {...a11y("name", false)}
                className="gd-ctl"
                data-autofocus
                required
                minLength={2}
                maxLength={80}
                placeholder="Bahan Cetak"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  revalidate({ name: e.target.value });
                }}
              />
              {err("name")}
            </div>
            <div className="gd-field">
              <label className="gd-field__label" htmlFor={`${id}-sortOrder`}>
                Urutan di menu
              </label>
              <span className="gd-input gd-input--block">
                <input
                  {...a11y("sortOrder")}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={999}
                  step={1}
                  value={sortOrder}
                  onChange={(e) => {
                    setSortOrder(e.target.value);
                    revalidate({ sortOrder: e.target.value });
                  }}
                />
              </span>
              <p className="gd-field__hint" id={`${id}-sortOrder-hint`}>
                Angka kecil tampil lebih dulu.
              </p>
              {err("sortOrder")}
            </div>
            <div className="gd-field gd-field--wide">
              <label className="gd-field__label" htmlFor={`${id}-slug`}>
                Slug alamat
                <span className="gd-field__opt">{slugTouched ? "diatur manual" : "otomatis dari nama"}</span>
              </label>
              <span className="gd-input gd-input--block gd-input--slug">
                <span aria-hidden="true">/katalog/</span>
                <input
                  {...a11y("slug")}
                  required
                  pattern="[a-z0-9\-]{2,40}"
                  maxLength={40}
                  spellCheck={false}
                  autoComplete="off"
                  value={slugTouched ? slug : effSlug}
                  onChange={(e) => {
                    const v = e.target.value.toLowerCase().replace(/\s+/g, "-");
                    setSlug(v);
                    setSlugTouched(true);
                    revalidate({ slug: v });
                  }}
                />
              </span>
              <p className="gd-field__hint" id={`${id}-slug-hint`}>
                {cat && effSlug !== cat.slug ? (
                  <>Alamat berubah dari /katalog/{cat.slug}. Tautan lama tidak berlaku lagi.</>
                ) : (
                  <>
                    Halaman kategori: <span className="mono">/katalog/{effSlug || "..."}</span>
                  </>
                )}
                {slugTouched && (
                  <>
                    {" "}
                    <button
                      type="button"
                      className="gd-reset"
                      onClick={() => {
                        setSlugTouched(false);
                        revalidate({ slug: slugify(name) });
                      }}
                    >
                      Pakai dari nama
                    </button>
                  </>
                )}
              </p>
              {err("slug")}
            </div>
            <div className="gd-field gd-field--wide">
              <label className="gd-field__label" htmlFor={`${id}-description`}>
                Deskripsi
                <span className="gd-field__opt">opsional</span>
              </label>
              <textarea
                {...a11y("description")}
                className="gd-ctl"
                rows={3}
                maxLength={255}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  revalidate({ description: e.target.value });
                }}
              />
              <p className="gd-field__hint" id={`${id}-description-hint`}>
                Tampil di bawah judul halaman katalog. {description.trim().length}/255
              </p>
              {err("description")}
            </div>
          </div>
        </fieldset>

        <PhotoField
          value={photo}
          onChange={(v) => {
            setPhoto(v);
            revalidate({ photo: v });
          }}
          previews={CATEGORY_PREVIEWS}
          error={errors.photo}
          label="Foto kategori"
          kind="kategori"
        />
      </form>
    </Dialog>
  );
}

function DeleteCategory({ cat, onClose }: { cat: AdminCategory; onClose: () => void }) {
  const toast = useToast();
  const refresh = useRefreshCatalog();
  const [error, setError] = useState<string | null>(null);
  const del = useMutation({
    mutationFn: () => api.del<DeleteResult>(`/admin/categories/${cat.id}`),
    onSuccess: async (r) => {
      toast(r.message);
      onClose();
      await refresh();
    },
    onError: (err) => setError(err.message),
  });

  return (
    <ConfirmDialog
      title={`Hapus kategori ${cat.name}?`}
      confirmLabel="Hapus kategori"
      pendingLabel="Menghapus"
      pending={del.isPending}
      confirmDisabled={!!error}
      error={error}
      onConfirm={() => !del.isPending && del.mutate()}
      onClose={onClose}
    >
      <div className="gd-confirm-prod">
        <ProductPhoto photo={cat.photo} className="gd-prod__thumb" />
        <div>
          <span className="mono">/katalog/{cat.slug}</span>
          <strong>{cat.name}</strong>
        </div>
      </div>
      {cat.productCount > 0 ? (
        <p>
          Kategori ini masih berisi <strong>{cat.productCount} produk</strong>
          {cat.archivedCount > 0 && ` (${cat.archivedCount} diarsipkan)`}. Kategori yang masih berisi produk tidak bisa dihapus.
        </p>
      ) : (
        <p>Kategori ini kosong. Kategori akan hilang dari menu toko dan halaman /katalog/{cat.slug} tidak bisa dibuka lagi.</p>
      )}
    </ConfirmDialog>
  );
}
