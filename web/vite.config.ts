import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Saat `npm run dev`, permintaan /api dan /uploads diteruskan ke server Express (port 3000).
const api = `http://localhost:${process.env.API_PORT || 3000}`;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": api,
      "/uploads": api,
    },
  },
  build: { target: "es2022" },
});
