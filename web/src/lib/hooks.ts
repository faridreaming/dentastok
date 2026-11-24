import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { useToast } from "../components/Toast";
import { api, ApiError, type Cart, type User } from "./api";

/** Pengguna yang sedang masuk (null bila belum). */
export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: () => api.get<{ user: User | null }>("/me").then((d) => d.user),
    staleTime: 60_000,
  });
}

/** Keranjang pengguna. Hanya dimuat bila sudah masuk. */
export function useCart(enabled = true) {
  const me = useMe();
  return useQuery({
    queryKey: ["cart"],
    queryFn: () => api.get<Cart>("/cart"),
    enabled: enabled && !!me.data,
  });
}

/** Tambah produk ke keranjang. Bila belum masuk, arahkan ke halaman Masuk. */
export function useAddToCart() {
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const me = useMe();
  return useMutation({
    mutationFn: async (v: { productId: number; qty?: number; name: string }) => {
      if (!me.data) {
        navigate(`/masuk?next=${encodeURIComponent(location.pathname + location.search)}`);
        throw new ApiError(401, "Silakan masuk dulu untuk belanja.");
      }
      return api.post<Cart & { capped: boolean; stock: number }>("/cart/items", { productId: v.productId, qty: v.qty ?? 1 });
    },
    onSuccess: (cart, v) => {
      qc.setQueryData(["cart"], cart);
      toast(cart.capped ? `Jumlah ${v.name} disesuaikan dengan stok (${cart.stock})` : `${v.name} masuk ke keranjang`);
    },
    onError: (err) => toast(err.message),
  });
}

/** "Kabari saat tersedia" */
export function useStockAlert() {
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const me = useMe();
  return useMutation({
    mutationFn: async (v: { code: string; name: string }) => {
      if (!me.data) {
        navigate(`/masuk?next=${encodeURIComponent(location.pathname)}`);
        throw new ApiError(401, "Silakan masuk dulu.");
      }
      return api.post(`/products/${encodeURIComponent(v.code)}/alert`);
    },
    onSuccess: (_d, v) => {
      qc.invalidateQueries({ queryKey: ["product", v.code] });
      toast(`Kami kabari lewat WhatsApp saat ${v.name} tersedia`);
    },
    onError: (err) => toast(err.message),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () => api.post("/auth/logout"),
    onSuccess: () => {
      navigate("/masuk");
      qc.setQueryData(["me"], null);
      qc.removeQueries({ predicate: (q) => q.queryKey[0] !== "me" });
    },
  });
}
