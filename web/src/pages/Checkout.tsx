import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { Layout } from "../components/Layout";
import { Icon, LoadState, ProductPhoto } from "../components/ui";
import { api, ApiError, type Cart, type Order, type ShippingMethod, type User } from "../lib/api";
import { rupiah } from "../lib/format";
import { useCart, useMe } from "../lib/hooks";

const ZONES = [
  "Medan Kota, zona 1",
  "Medan Baru, zona 1",
  "Medan Johor, zona 1",
  "Deli Serdang, zona 2",
  "Binjai, zona 2",
  "Luar Medan, zona 3",
];

const BANKS = ["BCA", "BNI", "BRI", "Mandiri"];

/** Label pendek ongkir di ringkasan, mengikuti mockup ("Ongkos kirim, kurir instan"). */
const SHIP_SHORT: Record<string, string> = { instan: "kurir instan", reguler: "reguler Medan", luar: "ekspedisi" };

/** "081234567890" menjadi "0812 3456 7890" supaya mudah dibaca. */
const formatPhone = (p: string) => (/^\d{10,14}$/.test(p) ? p.replace(/^(\d{4})(\d{4})(\d+)$/, "$1 $2 $3") : p);

type PaymentMethod = "va" | "qris" | "tempo";

export function Checkout() {
  const me = useMe();
  const cart = useCart();
  const shipping = useQuery({
    queryKey: ["shipping-methods"],
    queryFn: () => api.get<{ methods: ShippingMethod[] }>("/shipping-methods").then((d) => d.methods),
    staleTime: 10 * 60_000,
  });
  const placed = useRef(false);

  const error = me.error ?? cart.error ?? shipping.error;
  const ready = me.data && cart.data && shipping.data;

  if (ready && cart.data!.items.length === 0 && !placed.current) return <Navigate to="/keranjang" replace />;

  return (
    <Layout page="checkout" title="Checkout">
      <main className="wrap page co">
        <div className="co__title">
          <h1>Checkout</h1>
          <ol className="steps" aria-label="Langkah checkout">
            <li className="steps__item is-done">
              <Link to="/keranjang">
                <span className="steps__dot">
                  <Icon name="check-white" size={14} />
                </span>
                <span className="steps__label">
                  Keranjang<span className="sr-only">, selesai</span>
                </span>
              </Link>
            </li>
            <li className="steps__line is-done" aria-hidden="true" />
            <li className="steps__item is-current" aria-current="step">
              <span className="steps__dot">2</span>
              <span className="steps__label">Checkout</span>
            </li>
            <li className="steps__line" aria-hidden="true" />
            <li className="steps__item">
              <span className="steps__dot">3</span>
              <span className="steps__label">Selesai</span>
            </li>
          </ol>
        </div>

        {ready ? (
          <CheckoutForm user={me.data!} cart={cart.data!} methods={shipping.data!} onPlaced={() => (placed.current = true)} />
        ) : (
          <LoadState error={error} label="Memuat checkout" />
        )}
      </main>
    </Layout>
  );
}

function CheckoutForm({ user, cart, methods, onPlaced }: { user: User; cart: Cart; methods: ShippingMethod[]; onPlaced: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const orgRef = useRef<HTMLInputElement>(null);

  const [orgName, setOrgName] = useState(user.orgName);
  const [recipientName, setRecipientName] = useState(user.picName);
  const [phone, setPhone] = useState(formatPhone(user.phone));
  const [cityZone, setCityZone] = useState(user.cityZone || ZONES[0]);
  const [address, setAddress] = useState(user.address ?? "");
  const [saveAddress, setSaveAddress] = useState(true);
  const [shippingCode, setShippingCode] = useState(methods[0]?.code ?? "");
  const [payment, setPayment] = useState<PaymentMethod>("va");
  const [bank, setBank] = useState(BANKS[0]);

  const zones = ZONES.includes(user.cityZone) || !user.cityZone ? ZONES : [user.cityZone, ...ZONES];
  const ship = methods.find((m) => m.code === shippingCode);
  const { subtotal, discount, productCount } = cart.summary;
  const total = Math.max(0, subtotal - discount + (ship?.cost ?? 0));

  const order = useMutation({
    mutationFn: () =>
      api.post<{ order: Order }>("/orders", {
        orgName,
        recipientName,
        phone,
        cityZone,
        address,
        saveAddress,
        shippingCode,
        paymentMethod: payment,
        paymentDetail: payment === "va" ? bank : "",
      }),
    onSuccess: ({ order }) => {
      onPlaced();
      navigate(`/pembayaran/${order.id}`, { replace: true });
      qc.setQueryData(["orders", "detail", String(order.id)], order);
      void qc.invalidateQueries({ queryKey: ["cart"] });
      void qc.invalidateQueries({ queryKey: ["home"] });
      void qc.invalidateQueries({ queryKey: ["orders"] });
      void qc.invalidateQueries({ queryKey: ["me"] });
      void qc.invalidateQueries({ queryKey: ["product"] });
    },
    onError: (err) => {
      // Stok berubah: muat ulang keranjang supaya angka di ringkasan ikut terbaru.
      if (err instanceof ApiError && err.status === 409) void qc.invalidateQueries({ queryKey: ["cart"] });
    },
  });

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (order.isPending) return;
    order.mutate();
  };

  const clearAddress = () => {
    setOrgName("");
    setRecipientName("");
    setPhone("");
    setAddress("");
    orgRef.current?.focus();
  };

  const err = order.error;

  return (
    <form className="co__body" id="checkout-form" onSubmit={onSubmit}>
      <div className="co__form">
        <section className="panel co-card" aria-labelledby="alamat">
          <div className="co-card__head">
            <h2 id="alamat">Alamat pengiriman</h2>
            <button className="co-card__link" type="button" onClick={clearAddress}>
              Pakai alamat lain
            </button>
          </div>
          <div className="co-card__fields">
            <div className="field-row">
              <div className="field">
                <label htmlFor="nama-lab">Nama laboratorium</label>
                <input
                  ref={orgRef}
                  id="nama-lab"
                  name="orgName"
                  type="text"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  autoComplete="organization"
                  minLength={3}
                  maxLength={120}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="penerima">Nama penerima</label>
                <input
                  id="penerima"
                  name="recipientName"
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  autoComplete="name"
                  minLength={3}
                  maxLength={120}
                  required
                />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="wa">Nomor WhatsApp</label>
                <input
                  id="wa"
                  name="phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  autoComplete="tel"
                  inputMode="tel"
                  pattern="[0-9+ \-]{9,18}"
                  title="Nomor WhatsApp, mis. 0812 3456 7890"
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="zona">Kota dan zona ongkir</label>
                <select id="zona" name="cityZone" value={cityZone} onChange={(e) => setCityZone(e.target.value)} required>
                  {zones.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="alamat-lengkap">Alamat lengkap</label>
              <input
                id="alamat-lengkap"
                name="address"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                autoComplete="street-address"
                minLength={10}
                maxLength={255}
                required
              />
            </div>
            <label className="check">
              <input type="checkbox" name="saveAddress" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} />
              <span>Simpan sebagai alamat utama lab</span>
            </label>
          </div>
        </section>

        <section className="panel co-card" aria-labelledby="kirim">
          <div className="co-card__head">
            <h2 id="kirim">Metode pengiriman</h2>
          </div>
          <div className="options" role="radiogroup" aria-labelledby="kirim">
            {methods.map((m) => (
              <label className="option" key={m.code}>
                <input
                  type="radio"
                  name="shippingCode"
                  value={m.code}
                  checked={shippingCode === m.code}
                  onChange={() => setShippingCode(m.code)}
                  required
                />
                <span className="option__text">
                  <strong>{m.name}</strong>
                  <span>{m.eta}</span>
                </span>
                <span className="option__price">{rupiah(m.cost)}</span>
              </label>
            ))}
          </div>
        </section>

        <section className="panel co-card" aria-labelledby="bayar">
          <div className="co-card__head">
            <h2 id="bayar">Metode pembayaran</h2>
          </div>
          <div className="options" role="radiogroup" aria-labelledby="bayar">
            <label className="option">
              <input type="radio" name="paymentMethod" value="va" checked={payment === "va"} onChange={() => setPayment("va")} required />
              <span className="option__text">
                <strong>Virtual account</strong>
                <span>Konfirmasi otomatis, tanpa unggah bukti transfer</span>
                <span className="banks" role="radiogroup" aria-label="Bank virtual account">
                  {BANKS.map((b) => (
                    <button
                      key={b}
                      type="button"
                      role="radio"
                      aria-checked={payment === "va" && bank === b}
                      tabIndex={bank === b ? 0 : -1}
                      onClick={() => {
                        setBank(b);
                        setPayment("va");
                      }}
                      onKeyDown={(e) => {
                        const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
                        if (!d) return;
                        e.preventDefault();
                        const next = BANKS[(BANKS.indexOf(bank) + d + BANKS.length) % BANKS.length];
                        setBank(next);
                        setPayment("va");
                        const group = e.currentTarget.parentElement;
                        requestAnimationFrame(() => group?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus());
                      }}
                    >
                      {b}
                    </button>
                  ))}
                </span>
              </span>
            </label>
            <label className="option">
              <input type="radio" name="paymentMethod" value="qris" checked={payment === "qris"} onChange={() => setPayment("qris")} />
              <span className="option__text">
                <strong>QRIS</strong>
                <span>Bayar dari aplikasi bank atau dompet digital</span>
              </span>
            </label>
            <label className={"option" + (user.isSubscriber ? "" : " is-disabled")}>
              <input
                type="radio"
                name="paymentMethod"
                value="tempo"
                checked={payment === "tempo"}
                onChange={() => setPayment("tempo")}
                disabled={!user.isSubscriber}
                aria-describedby={user.isSubscriber ? undefined : "tempo-note"}
              />
              <span className="option__text">
                <strong>Tempo 14 hari</strong>
                <span>Khusus lab langganan, faktur dibayar paling lambat 14 hari</span>
                {!user.isSubscriber && (
                  <span className="option__note" id="tempo-note">
                    Akun Anda belum berlangganan. Hubungi kami lewat WhatsApp untuk mengaktifkan tempo.
                  </span>
                )}
              </span>
            </label>
          </div>
        </section>
      </div>

      <aside className="panel co-sum" aria-labelledby="ringkasan">
        <div className="co-sum__head">
          <h2 id="ringkasan">Ringkasan pesanan</h2>
          <span>{productCount} produk</span>
        </div>
        <ul className="co-sum__items">
          {cart.items.map((i) => (
            <li key={i.product.id}>
              <ProductPhoto photo={i.product.photo} alt={i.product.shortName} />
              <div className="co-sum__text">
                <strong>{i.product.name}</strong>
                <span>
                  {i.qty} × {rupiah(i.product.price)}
                </span>
              </div>
              <span className="co-sum__amount">{rupiah(i.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <hr className="co-sum__line" />
        <div className="co-sum__row">
          <span>Subtotal</span>
          <strong>{rupiah(subtotal)}</strong>
        </div>
        <div className="co-sum__row">
          <span>Ongkos kirim, {ship ? (SHIP_SHORT[ship.code] ?? ship.name.toLowerCase()) : "pilih pengiriman"}</span>
          <strong>{rupiah(ship?.cost ?? 0)}</strong>
        </div>
        {discount > 0 && (
          <div className="co-sum__row">
            <span>Diskon langganan lab</span>
            <strong className="co-sum__discount">-{rupiah(discount)}</strong>
          </div>
        )}
        <hr className="co-sum__line" />
        <div className="co-sum__total">
          <span>Total bayar</span>
          <strong aria-live="polite">{rupiah(total)}</strong>
        </div>
        {err && (
          <div className="form-error" role="alert">
            {err.message}
            {err instanceof ApiError && err.status === 409 && (
              <>
                {" "}
                <Link className="form-error__link" to="/keranjang">
                  Buka keranjang
                </Link>
              </>
            )}
          </div>
        )}
        <button
          className="btn btn--primary btn--block co-sum__pay"
          type="submit"
          disabled={order.isPending}
          aria-busy={order.isPending || undefined}
        >
          {order.isPending ? "Memproses pembayaran..." : `Bayar ${rupiah(total)}`}
        </button>
        <p className="co-sum__secure">
          <Icon name="lock" size={15} />
          Pembayaran diproses aman oleh Midtrans
        </p>
        <p className="co-sum__terms">Dengan membayar, Anda menyetujui syarat pembelian DentaStok.</p>
      </aside>
    </form>
  );
}
