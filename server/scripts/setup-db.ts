/**
 * Membuat database DentaStok, membuat ulang semua tabel, dan mengisi data contoh.
 * Jalankan dari root proyek: npm run db:setup
 * PERHATIAN: semua data di database DB_NAME akan dihapus dan diisi ulang.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";
import mysql from "mysql2/promise";
import { dbConfig } from "../src/db.js";
import { UPLOAD_DIR } from "../src/upload.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (f: string) => fs.readFileSync(path.join(here, "../db", f), "utf8");

export const DEMO_PASSWORDS = {
  __HASH_SEJAHTERA__: "sejahtera123",
  __HASH_PRIMA__: "prima12345",
  __HASH_MANDIRI__: "mandiri123",
  __HASH_GUDANG__: "gudang123",
};

async function main() {
  if (!/^[A-Za-z0-9_]+$/.test(dbConfig.database)) throw new Error("DB_NAME hanya boleh huruf, angka, dan garis bawah.");
  console.log(`Menghubungkan ke MySQL ${dbConfig.user}@${dbConfig.host}:${dbConfig.port} ...`);
  const conn = await mysql.createConnection({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    multipleStatements: true,
    timezone: "+07:00",
    charset: "utf8mb4",
  });
  await conn.query(
    `CREATE DATABASE IF NOT EXISTS \`${dbConfig.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  );
  await conn.query(`USE \`${dbConfig.database}\``);

  // --if-empty: hanya isi database yang masih kosong (dipakai otomatis saat server hosting dinyalakan)
  if (process.argv.includes("--if-empty")) {
    const [rows]: any = await conn.query("SHOW TABLES LIKE 'products'");
    if (rows.length) {
      console.log(`Database "${dbConfig.database}" sudah berisi data, setup dilewati.`);
      await conn.end();
      return;
    }
    console.log(`Database "${dbConfig.database}" masih kosong, mengisi data awal ...`);
  }
  await conn.query("SET time_zone = '+07:00'");

  console.log("Membuat tabel ...");
  await conn.query(read("schema.sql"));

  console.log("Mengisi data contoh ...");
  let seed = read("seed.sql");
  for (const [marker, pwd] of Object.entries(DEMO_PASSWORDS)) {
    seed = seed.replaceAll(marker, bcrypt.hashSync(pwd, 10));
  }
  await conn.query(seed);

  console.log("Membuat riwayat penjualan 4 bulan untuk laporan ...");
  await generateHistory(conn);

  const [[counts]]: any = await conn.query(
    "SELECT (SELECT COUNT(*) FROM products) AS products, (SELECT COUNT(*) FROM orders) AS orders, (SELECT COUNT(*) FROM users) AS users",
  );
  await conn.end();

  // Hapus foto unggahan lama (ulasan dan produk) karena tabelnya sudah diisi ulang
  for (const dir of ["reviews", "products", "categories"]) {
    const uploads = path.join(UPLOAD_DIR, dir);
    if (process.env.KEEP_UPLOADS !== "1" && fs.existsSync(uploads)) {
      for (const f of fs.readdirSync(uploads)) fs.rmSync(path.join(uploads, f), { force: true });
    }
  }

  console.log(`Selesai: ${counts.products} produk, ${counts.orders} pesanan, ${counts.users} akun.`);
  console.log("\nAkun demo:");
  console.log("  Pelanggan : lab.sejahtera@gmail.com / sejahtera123");
  console.log("  Gudang    : gudang@dentastok.id / gudang123");
}

/** Angka acak yang selalu sama setiap setup (mulberry32), supaya laporan demo konsisten. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Tambah pelanggan lain dan sekitar 90 pesanan selama 120 hari terakhir,
 * supaya laporan penjualan di panel gudang punya data. Setelah itu nomor faktur
 * semua pesanan diurutkan ulang sesuai tanggal.
 */
async function generateHistory(conn: mysql.Connection) {
  const rand = rng(20261125);
  const pick = (a: any[]): any => a[Math.floor(rand() * a.length)];
  const hash = bcrypt.hashSync("demo12345", 10);
  const labs = [
    ["lab", "Lab Gigi Harapan", "Budi Siregar", "081266612345", "lab.harapan@gmail.com", "Pematangsiantar, zona 3", "Jl. Merdeka No. 45, Pematangsiantar"],
    ["klinik", "Klinik Gigi Ceria", "drg. Nanda Putri", "085277788812", "klinik.ceria@gmail.com", "Medan Tembung, zona 1", "Jl. Pancing No. 7, Medan Tembung"],
    ["lab", "Lab Dental Utama", "Hendra Saragih", "081399912377", "lab.utama@gmail.com", "Deli Serdang, zona 2", "Jl. Pasar Merah No. 3, Deli Serdang"],
  ];
  for (const l of labs) {
    await conn.query(
      "INSERT INTO users (account_type, org_name, pic_name, phone, email, city_zone, address, password_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [...l, hash],
    );
  }
  const [users]: any = await conn.query("SELECT id, pic_name, phone, address, city_zone FROM users WHERE role = 'pelanggan' AND id <> 1");
  const [products]: any = await conn.query("SELECT id, code, name, short_name, unit, price, popularity FROM products");
  const [ships]: any = await conn.query("SELECT * FROM shipping_methods");
  // Produk populer lebih sering muncul
  const weighted: any[] = products.flatMap((p: any) => Array(Math.max(1, Math.round(p.popularity / 12))).fill(p));

  for (let i = 0; i < 90; i++) {
    const fresh = i < 2; // dua pesanan hari ini yang masih diproses, untuk demo panel gudang
    const daysAgo = fresh ? 0 : Math.floor(Math.pow(rand(), 1.15) * 120) + 1;
    const u = pick(users);
    const ship = u.city_zone.includes("zona 1") ? pick(ships.filter((s: any) => s.code !== "luar")) : pick(ships.filter((s: any) => s.code !== "instan"));
    const status = fresh ? "diproses" : rand() < 0.05 ? "dibatalkan" : daysAgo <= 1 ? "dikirim" : "selesai";
    const pay = pick(["va", "va", "va", "qris", "qris"]);
    const [ins]: any = await conn.query(
      `INSERT INTO orders (invoice_no, user_id, status, recipient_name, phone, address, city_zone, shipping_code, shipping_name,
         shipping_eta, shipping_cost, payment_method, payment_detail, subtotal, discount, total, item_count, resi,
         created_at, paid_at, shipped_at, delivered_at, received_by, cancelled_at, cancelled_by, cancel_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, ?,
         NOW() - INTERVAL ? DAY - INTERVAL ? MINUTE, NOW() - INTERVAL ? DAY - INTERVAL ? MINUTE,
         ?, ?, ?, ?, ?, ?)`,
      [
        `TMP/${i}`, u.id, status, u.pic_name, u.phone, u.address, u.city_zone, ship.code, ship.name, ship.eta, ship.cost,
        pay, pay === "va" ? pick(["BCA", "BNI", "BRI", "Mandiri"]) : "",
        status === "dibatalkan" || fresh ? null : `JNE REG 0012 ${String(Math.floor(rand() * 1e8)).padStart(8, "0").replace(/(\d{4})(\d{4})/, "$1 $2")}`,
        daysAgo, Math.floor(rand() * 480), daysAgo, Math.floor(rand() * 480),
        status === "dibatalkan" || fresh ? null : new Date(Date.now() - (daysAgo - 0.5) * 86400000),
        status === "selesai" ? new Date(Date.now() - (daysAgo - 1) * 86400000) : null,
        status === "selesai" ? u.pic_name : null,
        status === "dibatalkan" ? new Date(Date.now() - daysAgo * 86400000) : null,
        status === "dibatalkan" ? "gudang" : null,
        status === "dibatalkan" ? "Stok tidak mencukupi saat dikemas" : null,
      ],
    );
    const n = 1 + Math.floor(rand() * 3);
    const chosen = new Map<number, any>();
    while (chosen.size < n) {
      const p = pick(weighted);
      chosen.set(p.id, p);
    }
    for (const p of chosen.values()) {
      await conn.query(
        "INSERT INTO order_items (order_id, product_id, product_code, product_name, short_name, unit, price, qty) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [ins.insertId, p.id, p.code, p.name, p.short_name, p.unit, p.price, 1 + Math.floor(rand() * 4)],
      );
    }
  }

  // Hitung ulang ringkasan semua pesanan (diskon langganan hanya untuk akun langganan)
  await conn.query(`
    UPDATE orders o JOIN (
      SELECT oi.order_id, SUM(oi.price * oi.qty) AS subtotal, SUM(oi.qty) AS item_count,
             SUM(CASE WHEN u.is_subscriber = 1 AND p.subscriber_price IS NOT NULL THEN (oi.price - p.subscriber_price) * oi.qty ELSE 0 END) AS discount
      FROM order_items oi JOIN orders o2 ON o2.id = oi.order_id JOIN users u ON u.id = o2.user_id JOIN products p ON p.id = oi.product_id
      GROUP BY oi.order_id
    ) t ON t.order_id = o.id
    SET o.subtotal = t.subtotal, o.item_count = t.item_count, o.discount = t.discount, o.total = t.subtotal + o.shipping_cost - t.discount`);

  // Nomor faktur berurutan sesuai tanggal: INV/tahun/bulan/urutan
  const [all]: any = await conn.query("SELECT id, created_at FROM orders ORDER BY created_at, id");
  await conn.query("UPDATE orders SET invoice_no = CONCAT('TMP2/', id)");
  let seq = 30;
  for (const o of all) {
    seq += 1;
    const d = new Date(o.created_at);
    const inv = `INV/${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(seq).padStart(4, "0")}`;
    await conn.query("UPDATE orders SET invoice_no = ? WHERE id = ?", [inv, o.id]);
  }
}

main().catch((err) => {
  console.error("\nGagal menyiapkan database:", err.message);
  if (err.code === "ER_ACCESS_DENIED_ERROR") console.error("Periksa DB_USER dan DB_PASSWORD di server/.env");
  if (err.code === "ECONNREFUSED") console.error("MySQL belum berjalan. Di Windows: buka Services lalu start MySQL80.");
  process.exit(1);
});
