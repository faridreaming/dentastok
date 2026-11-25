import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cookieParser from "cookie-parser";
import express from "express";
import { loadUser } from "./auth.js";
import { dbConfig, pool } from "./db.js";
import { errorHandler, HttpError } from "./http.js";
import { adminRouter } from "./routes/admin.js";
import { adminCatalogRouter } from "./routes/adminCatalog.js";
import { reportRouter } from "./routes/report.js";
import { authRouter } from "./routes/auth.js";
import { cartRouter } from "./routes/cart.js";
import { catalogRouter } from "./routes/catalog.js";
import { ordersRouter } from "./routes/orders.js";
import { reviewsRouter } from "./routes/reviews.js";
import { UPLOAD_DIR } from "./upload.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST = path.resolve(here, "../../web/dist");
const PORT = Number(process.env.PORT || 3000);

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

const api = express.Router();
api.use(loadUser);
api.get("/health", async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ ok: true, database: dbConfig.database });
});
api.use(authRouter, catalogRouter, cartRouter, ordersRouter, reviewsRouter, adminRouter, adminCatalogRouter, reportRouter);
api.use((_req, _res, next) => next(new HttpError(404, "Endpoint tidak ditemukan.")));
app.use("/api", api);

app.use("/uploads", express.static(UPLOAD_DIR, { maxAge: "7d" }));

// Mode produksi lokal: sajikan hasil build SPA dan arahkan semua rute ke index.html
if (fs.existsSync(path.join(WEB_DIST, "index.html"))) {
  app.use(express.static(WEB_DIST, { index: false, maxAge: "1h" }));
  app.get(/^(?!\/(api|uploads)\/).*/, (_req, res) => res.sendFile(path.join(WEB_DIST, "index.html")));
}

app.use(errorHandler);

app.listen(PORT, async () => {
  console.log(`DentaStok API berjalan di http://localhost:${PORT}`);
  try {
    await pool.query("SELECT 1 FROM products LIMIT 1");
    console.log(`Terhubung ke MySQL ${dbConfig.host}:${dbConfig.port}, database "${dbConfig.database}".`);
  } catch (e: any) {
    console.error(`\nBelum bisa memakai database "${dbConfig.database}": ${e.message}`);
    console.error("Cek server/.env lalu jalankan: npm run db:setup\n");
  }
});
