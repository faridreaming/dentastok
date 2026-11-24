# DentaStok

Toko daring bahan habis pakai untuk laboratorium dan klinik gigi di Medan. Dibuat untuk mata kuliah Praktik E-Commerce (PLMKK702), Politeknik Negeri Medan.

Repo ini berisi dua versi:

| Folder | Isi | Jalan di |
|--------|-----|----------|
| `web/` + `server/` | Aplikasi lengkap: SPA React + API Express + database MySQL | Laptop (lokal) |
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

## GitHub Pages

Situs statis ada di folder `docs/`. Di GitHub: Settings → Pages → Deploy from a branch → `main` dan folder `/docs`.

## Catatan

Data produk, harga, dan pengguna adalah data contoh. Foto produk dari sumber foto gratis. Huruf IBM Plex memakai lisensi SIL Open Font License.

Dibuat dengan bantuan Claude (AI) untuk penulisan kode; ide, desain, dan keputusan dari penulis.

Muhammad Farid Yamin, 2305181063, TRPL-7C.
