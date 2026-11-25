/** Klien API kecil di atas fetch. Semua endpoint ada di server/src/routes. */

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, credentials: "same-origin", headers: {} };
  if (body instanceof FormData) {
    init.body = body;
  } else if (body !== undefined) {
    (init.headers as Record<string, string>)["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  let res: Response;
  try {
    res = await fetch("/api" + url, init);
  } catch {
    throw new ApiError(0, "Tidak bisa terhubung ke server. Pastikan server berjalan.");
  }
  const data = res.headers.get("content-type")?.includes("application/json") ? await res.json() : null;
  if (!res.ok) throw new ApiError(res.status, data?.error || `Permintaan gagal (${res.status}).`);
  return data as T;
}

export const api = {
  get: <T>(url: string) => request<T>("GET", url),
  post: <T>(url: string, body?: unknown) => request<T>("POST", url, body ?? {}),
  patch: <T>(url: string, body?: unknown) => request<T>("PATCH", url, body ?? {}),
  del: <T>(url: string) => request<T>("DELETE", url),
};

/* ---------- Tipe data dari API ---------- */

export interface Photo { src: string; zoom: number; x: number; y: number }

export interface Product {
  id: number;
  code: string;
  name: string;
  shortName: string;
  brand: string;
  category: { slug: string; name: string };
  typeLabel: string | null;
  price: number;
  subscriberPrice: number | null;
  unit: string;
  stock: number;
  restockDate: string | null; // YYYY-MM-DD
  preorder: boolean;
  photo: Photo;
  popularity: number;
  isActive: boolean; // false = diarsipkan, tidak dijual
}

export interface ProductDetail extends Product {
  headline: string;
  description: string;
  uses: string[];
  specs: [string, string][];
}

export interface Category { id: number; slug: string; name: string; description: string; photo: Photo; sortOrder: number; productCount: number }

export interface User {
  id: number;
  accountType: "lab" | "klinik";
  orgName: string;
  picName: string;
  phone: string;
  email: string;
  cityZone: string;
  address: string | null;
  isSubscriber: boolean;
  role: "pelanggan" | "gudang";
}

export interface CartItem { product: Product; qty: number; lineTotal: number; discount: number }
export interface Cart {
  items: CartItem[];
  summary: { productCount: number; itemCount: number; subtotal: number; discount: number; shipping: number; total: number; isSubscriber: boolean };
}

export interface ShippingMethod { code: string; name: string; eta: string; cost: number }

export type OrderStatus = "diproses" | "dikirim" | "selesai" | "dibatalkan";

export interface OrderItem {
  productId: number;
  code: string;
  name: string;
  shortName: string;
  unit: string;
  price: number;
  qty: number;
  photo: Photo | null;
  reviewId: number | null;
}

export interface Order {
  id: number;
  invoiceNo: string;
  status: OrderStatus;
  createdAt: string;
  paidAt: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  receivedBy: string | null;
  cancelledAt: string | null;
  cancelledBy: "pelanggan" | "gudang" | null;
  cancelReason: string | null;
  resi: string | null;
  recipientName: string;
  phone: string;
  address: string;
  cityZone: string;
  shipping: ShippingMethod;
  payment: { method: "va" | "qris" | "tempo"; detail: string };
  subtotal: number;
  discount: number;
  total: number;
  itemCount: number;
  productCount: number;
  items: OrderItem[];
}

export interface Review {
  id: number;
  orderId: number;
  invoiceNo: string;
  rating: number;
  body: string;
  tags: string[];
  status: "menunggu" | "tampil";
  createdAt: string;
  author: string;
  product: { id: number; code: string; name: string; shortName: string; brand: string; photo: Photo };
  photos: string[];
  remainingInOrder: number;
}

export interface PublicReview {
  id: number;
  rating: number;
  body: string;
  tags: string[];
  createdAt: string;
  author: string;
  city: string;
  photos: string[];
}
