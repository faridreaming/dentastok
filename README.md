# DentaStok

Toko daring bahan habis pakai untuk laboratorium dan klinik gigi di Medan. Dibuat untuk mata kuliah Praktik E-Commerce (PLMKK702), Politeknik Negeri Medan.

Repo ini berisi dua versi:

| Folder | Isi | Jalan di |
|--------|-----|----------|
| `web/` + `server/` | Aplikasi lengkap: SPA React + API Express + database MySQL | Laptop (lokal) dan Railway |
| `docs/` | Versi HTML statis yang sama persis dengan mockup Figma | GitHub Pages: https://faridreaming.github.io/dentastok/ |

## Fitur aplikasi lengkap

- Daftar dan masuk akun lab atau klinik (kata sandi di-hash bcrypt, sesi lewat cookie httpOnly).
- Katalog dengan filter kategori, tipe, merek, ketersediaan, urutan, pencarian, dan halaman.
- Stok asli dari database: meter stok, "Sisa N", "Habis, masuk tanggal", dan "Kabari saat tersedia".
- Keranjang tersimpan di database, harga langganan untuk lab langganan.
- Checkout dalam satu transaksi MySQL: baris produk dikunci (`SELECT ... FOR UPDATE`), stok dikurangi, faktur dibuat, keranjang dikosongkan. Pembayaran disimulasikan langsung lunas.
- Riwayat pesanan dengan status, resi, faktur yang bisa dicetak, dan "Pesan ulang" satu klik.
- Ulasan wajib berfoto (unggah 1 sampai 5 foto), tampil setelah diperiksa gudang.
- Panel gudang: proses pesanan (dikirim, diterima, batal), ubah stok dan harga, tampilkan ulasan.

## Teknologi

- **web/**: Vite, React 19, TypeScript, React Router, TanStack Query. CSS diambil langsung dari versi `docs/` supaya tampilan sama dengan mockup.
- **server/**: Node.js, Express 5, mysql2, zod (validasi), bcryptjs, multer (unggah foto).
- **Database**: MySQL 8. Skema di `server/db/schema.sql`, data contoh di `server/db/seed.sql`.

## Menjalankan di laptop (Windows)

Yang dibutuhkan: Node.js 20 atau lebih baru, dan MySQL 8 yang sedang berjalan (service `MySQL80`).

1. Salin file pengaturan database, lalu isi kata sandi user `root` MySQL kamu:

   ```powershell
   copy server\.env.example server\.env
   notepad server\.env
   ```

2. Pasang dependensi dan buat database beserta data contohnya:

   ```powershell
   npm run setup
   ```

   Perintah ini membuat database `dentastok`. Jalankan `npm run db:setup` kapan saja untuk mengembalikan data ke kondisi awal (misalnya sebelum presentasi).

3. Jalankan aplikasi:

   ```powershell
   npm start
   ```

   Buka http://localhost:3000.

Untuk pengembangan (perubahan kode langsung terlihat), pakai `npm run dev` lalu buka http://localhost:5173.

### Akun demo

| Peran | Email | Kata sandi |
|-------|-------|------------|
| Lab langganan (punya riwayat pesanan dan isi keranjang) | lab.sejahtera@gmail.com | sejahtera123 |
| Tim gudang (panel admin di menu Akun) | gudang@dentastok.id | gudang123 |

### Alur demo yang disarankan

1. Masuk sebagai Lab Gigi Sejahtera. Beranda menampilkan stok gudang dan saran pesan ulang dari riwayat.
2. Buka katalog, coba filter, buka detail produk, tambah ke keranjang.
3. Checkout. Perhatikan stok produk berkurang di beranda dan katalog.
4. Keluar, masuk sebagai gudang, tandai pesanan tadi dikirim lalu diterima.
5. Masuk lagi sebagai lab, beri ulasan berfoto dari riwayat pesanan.
6. Sebagai gudang, tampilkan ulasan itu. Ulasan muncul di halaman produk.

Buka MySQL Workbench ke database `dentastok` untuk menunjukkan isi tabel `orders`, `order_items`, dan `products` berubah.

## Struktur

```
docs/            versi HTML statis (GitHub Pages)
server/
  db/            schema.sql, seed.sql
  scripts/       setup-db.ts
  src/routes/    auth, catalog, cart, orders, reviews, admin
  uploads/       foto ulasan yang diunggah (tidak ikut git)
web/
  public/        font, ikon, foto produk
  src/pages/     satu komponen per halaman
  src/styles/    style.css bersama + CSS per halaman
```

## Hosting di Railway

Aplikasi lengkap (Node.js + MySQL) di-hosting di [Railway](https://railway.com). Tidak perlu file konfigurasi khusus: Railway menjalankan `npm run build` lalu `npm start`. Saat pertama nyala, `npm start` otomatis membuat tabel dan data contoh bila database masih kosong, dan tidak menyentuh data yang sudah ada pada nyala berikutnya.

1. Push repo ini ke GitHub.
2. Di Railway: **New Project → Deploy from GitHub repo → faridreaming/dentastok**.
3. Di proyek yang sama: **+ New → Database → MySQL**.
4. Buka service aplikasi → **Variables**, tambahkan:
   ```
   DATABASE_URL=${{MySQL.MYSQL_URL}}
   ```
   (`MySQL` adalah nama service database. Sesuaikan bila namanya lain.)
5. Service aplikasi → klik kanan → **Attach volume**, mount path `/data`. Foto produk dan ulasan yang diunggah disimpan di sini supaya tidak hilang saat deploy ulang.
6. Service aplikasi → **Settings → Networking → Generate Domain**. Situs bisa dibuka di alamat `*.up.railway.app` itu.

Variabel yang dibaca server: `DATABASE_URL` atau `MYSQL_URL`, atau `MYSQLHOST`/`MYSQLPORT`/`MYSQLUSER`/`MYSQLPASSWORD`/`MYSQLDATABASE`, lalu `DB_*` dari `server/.env` untuk lokal. Folder unggahan: `UPLOAD_DIR`, atau `<volume>/uploads` otomatis bila volume terpasang.

Untuk mengembalikan data hosting ke kondisi awal, jalankan dari laptop dengan alamat publik database (MySQL → Variables → `MYSQL_PUBLIC_URL`):

```powershell
$env:DATABASE_URL="<isi MYSQL_PUBLIC_URL>"; npm run db:setup
```

Paket gratis Railway membuat layanan tidur saat tidak dipakai, jadi buka situsnya beberapa detik sebelum presentasi supaya sudah bangun.

## GitHub Pages

Situs statis ada di folder `docs/`. Di GitHub: Settings → Pages → Deploy from a branch → `main` dan folder `/docs`.

## Catatan

Data produk, harga, dan pengguna adalah data contoh. Foto produk dari sumber foto gratis. Huruf IBM Plex memakai lisensi SIL Open Font License.

Dibuat dengan bantuan Claude (AI) untuk penulisan kode; ide, desain, dan keputusan dari penulis.

Muhammad Farid Yamin, 2305181063, TRPL-7C.
