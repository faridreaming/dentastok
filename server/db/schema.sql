-- Skema database DentaStok (MySQL 8)
-- Dijalankan oleh `npm run db:setup`. Semua tabel dibuat ulang (data contoh ada di seed.sql).

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS stock_alerts, review_photos, reviews, order_items, orders,
  cart_items, sessions, products, categories, shipping_methods, users;
SET FOREIGN_KEY_CHECKS = 1;

-- Akun lab atau klinik pelanggan
CREATE TABLE users (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  account_type   ENUM('lab', 'klinik') NOT NULL,
  org_name       VARCHAR(120) NOT NULL,           -- nama laboratorium atau klinik
  pic_name       VARCHAR(120) NOT NULL,           -- nama penanggung jawab
  phone          VARCHAR(20)  NOT NULL,
  email          VARCHAR(160) NOT NULL,
  city_zone      VARCHAR(80)  NOT NULL,           -- kota dan zona ongkir
  address        VARCHAR(255) NULL,               -- alamat utama (disimpan dari checkout)
  password_hash  VARCHAR(100) NOT NULL,
  is_subscriber  TINYINT(1)   NOT NULL DEFAULT 0, -- lab langganan dapat harga langganan
  role           ENUM('pelanggan', 'gudang') NOT NULL DEFAULT 'pelanggan', -- gudang = admin toko
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sesi login (token disimpan di cookie httpOnly)
CREATE TABLE sessions (
  token       CHAR(64)     NOT NULL PRIMARY KEY,
  user_id     INT UNSIGNED NOT NULL,
  expires_at  DATETIME     NOT NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE categories (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug        VARCHAR(40)  NOT NULL,
  name        VARCHAR(80)  NOT NULL,
  description VARCHAR(255) NOT NULL DEFAULT '',
  photo       VARCHAR(200) NOT NULL DEFAULT '',
  photo_zoom  DECIMAL(4,2) NOT NULL DEFAULT 1.00,
  photo_x     DECIMAL(4,2) NOT NULL DEFAULT 0.50,
  photo_y     DECIMAL(4,2) NOT NULL DEFAULT 0.50,
  sort_order  INT          NOT NULL DEFAULT 0,
  UNIQUE KEY uq_categories_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE products (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code             VARCHAR(20)  NOT NULL,          -- kode produk, mis. GP-IV-5G
  name             VARCHAR(160) NOT NULL,          -- nama lengkap di kartu produk
  short_name       VARCHAR(120) NOT NULL,          -- nama ringkas untuk papan stok dan riwayat
  brand            VARCHAR(60)  NOT NULL,
  category_id      INT UNSIGNED NOT NULL,
  type_label       VARCHAR(60)  NULL,              -- subtipe untuk filter, mis. "Tipe IV, die stone"
  price            INT UNSIGNED NOT NULL,          -- rupiah
  subscriber_price INT UNSIGNED NULL,              -- harga untuk lab langganan
  unit             VARCHAR(20)  NOT NULL,          -- ember, kotak, pcs, ...
  stock            INT UNSIGNED NOT NULL DEFAULT 0,
  restock_date     DATE         NULL,              -- tanggal barang masuk bila habis
  preorder         TINYINT(1)   NOT NULL DEFAULT 0,
  headline         VARCHAR(160) NOT NULL DEFAULT '',
  description      TEXT         NOT NULL,
  uses             JSON         NOT NULL,          -- daftar "Cocok untuk"
  specs            JSON         NOT NULL,          -- daftar [label, nilai]
  photo            VARCHAR(200) NOT NULL,          -- /img/... (bawaan) atau /uploads/products/... (unggahan)
  photo_zoom       DECIMAL(4,2) NOT NULL DEFAULT 1.00,
  photo_x          DECIMAL(4,2) NOT NULL DEFAULT 0.50, -- titik fokus 0 sampai 1
  photo_y          DECIMAL(4,2) NOT NULL DEFAULT 0.50,
  popularity       INT UNSIGNED NOT NULL DEFAULT 0,    -- jumlah dipesan 30 hari
  is_active        TINYINT(1)   NOT NULL DEFAULT 1, -- 0 = diarsipkan (tidak dijual, tetap ada di riwayat)
  created_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_products_code (code),
  KEY ix_products_category (category_id),
  CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE cart_items (
  user_id     INT UNSIGNED NOT NULL,
  product_id  INT UNSIGNED NOT NULL,
  qty         INT UNSIGNED NOT NULL,
  added_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, product_id),
  CONSTRAINT fk_cart_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_cart_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE shipping_methods (
  code        VARCHAR(20)  NOT NULL PRIMARY KEY,
  name        VARCHAR(80)  NOT NULL,
  eta         VARCHAR(120) NOT NULL,
  cost        INT UNSIGNED NOT NULL,
  sort_order  INT          NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE orders (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_no      VARCHAR(30)  NOT NULL,           -- INV/2026/09/0148
  user_id         INT UNSIGNED NOT NULL,
  status          ENUM('diproses', 'dikirim', 'selesai', 'dibatalkan') NOT NULL DEFAULT 'diproses',
  recipient_name  VARCHAR(120) NOT NULL,
  phone           VARCHAR(20)  NOT NULL,
  address         VARCHAR(255) NOT NULL,
  city_zone       VARCHAR(80)  NOT NULL,
  shipping_code   VARCHAR(20)  NOT NULL,
  shipping_name   VARCHAR(80)  NOT NULL,
  shipping_eta    VARCHAR(120) NOT NULL,
  shipping_cost   INT UNSIGNED NOT NULL,
  payment_method  ENUM('va', 'qris', 'tempo') NOT NULL,
  payment_detail  VARCHAR(60)  NOT NULL DEFAULT '', -- mis. "BCA"
  subtotal        INT UNSIGNED NOT NULL,
  discount        INT UNSIGNED NOT NULL DEFAULT 0,
  total           INT UNSIGNED NOT NULL,
  item_count      INT UNSIGNED NOT NULL,
  resi            VARCHAR(40)  NULL,
  created_at      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at         DATETIME     NULL,
  shipped_at      DATETIME     NULL,
  delivered_at    DATETIME     NULL,
  received_by     VARCHAR(120) NULL,
  cancelled_at    DATETIME     NULL,
  cancelled_by    ENUM('pelanggan', 'gudang') NULL,
  cancel_reason   VARCHAR(200) NULL,
  UNIQUE KEY uq_orders_invoice (invoice_no),
  KEY ix_orders_user (user_id, created_at),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE order_items (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id      INT UNSIGNED NOT NULL,
  product_id    INT UNSIGNED NOT NULL,
  product_code  VARCHAR(20)  NOT NULL,   -- salinan saat dipesan
  product_name  VARCHAR(160) NOT NULL,
  short_name    VARCHAR(120) NOT NULL,
  unit          VARCHAR(20)  NOT NULL,
  price         INT UNSIGNED NOT NULL,
  qty           INT UNSIGNED NOT NULL,
  KEY ix_items_order (order_id),
  CONSTRAINT fk_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_items_product FOREIGN KEY (product_id) REFERENCES products(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ulasan wajib berfoto, satu ulasan per produk per pesanan
CREATE TABLE reviews (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_id    INT UNSIGNED NOT NULL,
  product_id  INT UNSIGNED NOT NULL,
  user_id     INT UNSIGNED NOT NULL,
  rating      TINYINT UNSIGNED NOT NULL,
  body        TEXT         NOT NULL,
  tags        JSON         NOT NULL,
  status      ENUM('menunggu', 'tampil') NOT NULL DEFAULT 'menunggu',
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_reviews_order_product (order_id, product_id),
  KEY ix_reviews_product (product_id, status),
  CONSTRAINT fk_reviews_order FOREIGN KEY (order_id) REFERENCES orders(id),
  CONSTRAINT fk_reviews_product FOREIGN KEY (product_id) REFERENCES products(id),
  CONSTRAINT fk_reviews_user FOREIGN KEY (user_id) REFERENCES users(id),
  CONSTRAINT ck_reviews_rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE review_photos (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  review_id   INT UNSIGNED NOT NULL,
  path        VARCHAR(200) NOT NULL,
  sort_order  INT          NOT NULL DEFAULT 0,
  CONSTRAINT fk_photos_review FOREIGN KEY (review_id) REFERENCES reviews(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Permintaan "Kabari saat tersedia"
CREATE TABLE stock_alerts (
  user_id     INT UNSIGNED NOT NULL,
  product_id  INT UNSIGNED NOT NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, product_id),
  CONSTRAINT fk_alerts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_alerts_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
