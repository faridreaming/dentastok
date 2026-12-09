import { config } from "dotenv";
import mysql from "mysql2/promise";

config({ path: new URL("../.env", import.meta.url), quiet: true });

/**
 * Konfigurasi koneksi. Urutan prioritas:
 * 1. DATABASE_URL atau MYSQL_URL (mis. di Railway: DATABASE_URL = ${{MySQL.MYSQL_URL}})
 * 2. MYSQLHOST, MYSQLPORT, MYSQLUSER, MYSQLPASSWORD, MYSQLDATABASE (variabel bawaan Railway)
 * 3. DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME dari server/.env (lokal)
 */
function readDbConfig() {
  const url = process.env.DATABASE_URL || process.env.MYSQL_URL;
  if (url) {
    const u = new URL(url);
    return {
      host: u.hostname,
      port: Number(u.port || 3306),
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database: decodeURIComponent(u.pathname.replace(/^\//, "")) || "dentastok",
    };
  }
  const env = process.env;
  return {
    host: env.MYSQLHOST || env.DB_HOST || "127.0.0.1",
    port: Number(env.MYSQLPORT || env.DB_PORT || 3306),
    user: env.MYSQLUSER || env.DB_USER || "root",
    password: env.MYSQLPASSWORD ?? env.DB_PASSWORD ?? "",
    database: env.MYSQLDATABASE || env.DB_NAME || "dentastok",
  };
}

export const dbConfig = readDbConfig();

export const pool = mysql.createPool({
  ...dbConfig,
  waitForConnections: true,
  connectionLimit: 10,
  decimalNumbers: true, // DECIMAL dikembalikan sebagai number, bukan string
  dateStrings: false,
  timezone: "+07:00", // WIB
  charset: "utf8mb4",
});

// Samakan zona waktu sesi MySQL dengan WIB agar NOW() dan tanggal pesanan konsisten
pool.on("connection", (conn) => {
  conn.query("SET time_zone = '+07:00'");
});

export type Row = Record<string, any>;

/** Jalankan query dan kembalikan baris hasilnya. */
export async function query<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [rows] = await pool.query(sql, params);
  return rows as T[];
}

/** Ambil satu baris, atau null bila tidak ada. */
export async function queryOne<T = Row>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

/** Jalankan fungsi di dalam transaksi. Rollback otomatis bila terjadi error. */
export async function transaction<T>(fn: (conn: mysql.PoolConnection) => Promise<T>): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
