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
  await conn.query("SET time_zone = '+07:00'");

  console.log("Membuat tabel ...");
  await conn.query(read("schema.sql"));

  console.log("Mengisi data contoh ...");
  let seed = read("seed.sql");
  for (const [marker, pwd] of Object.entries(DEMO_PASSWORDS)) {
    seed = seed.replaceAll(marker, bcrypt.hashSync(pwd, 10));
  }
  await conn.query(seed);

  const [[counts]]: any = await conn.query(
    "SELECT (SELECT COUNT(*) FROM products) AS products, (SELECT COUNT(*) FROM orders) AS orders, (SELECT COUNT(*) FROM users) AS users",
  );
  await conn.end();

  // Hapus foto ulasan lama karena tabel ulasan sudah diisi ulang
  const uploads = path.join(here, "../uploads/reviews");
  if (process.env.KEEP_UPLOADS !== "1" && fs.existsSync(uploads)) {
    for (const f of fs.readdirSync(uploads)) fs.rmSync(path.join(uploads, f), { force: true });
  }

  console.log(`Selesai: ${counts.products} produk, ${counts.orders} pesanan, ${counts.users} akun.`);
  console.log("\nAkun demo:");
  console.log("  Pelanggan : lab.sejahtera@gmail.com / sejahtera123");
  console.log("  Gudang    : gudang@dentastok.id / gudang123");
}

main().catch((err) => {
  console.error("\nGagal menyiapkan database:", err.message);
  if (err.code === "ER_ACCESS_DENIED_ERROR") console.error("Periksa DB_USER dan DB_PASSWORD di server/.env");
  if (err.code === "ECONNREFUSED") console.error("MySQL belum berjalan. Di Windows: buka Services lalu start MySQL80.");
  process.exit(1);
});
