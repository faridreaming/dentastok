import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App";
import { ToastProvider } from "./components/Toast";
import { ApiError } from "./lib/api";

import "./styles/style.css";
import "./styles/app.css";
import "./styles/pages/beranda.css";
import "./styles/pages/katalog.css";
import "./styles/pages/produk.css";
import "./styles/pages/keranjang.css";
import "./styles/pages/checkout.css";
import "./styles/pages/pembayaran-berhasil.css";
import "./styles/pages/riwayat.css";
import "./styles/pages/auth.css";
import "./styles/pages/ulasan.css";
import "./styles/pages/ulasan-terkirim.css";
import "./styles/pages/gudang.css";
import "./styles/pages/bantuan.css";
import "./styles/pages/gudang-produk.css";
import "./styles/pages/gudang-laporan.css";
import "./styles/pages/akun.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: false,
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 1,
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ToastProvider>
          <App />
        </ToastProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
