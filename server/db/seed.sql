-- Data contoh DentaStok.
-- Tanggal pesanan dihitung mundur dari hari ini supaya demo selalu terlihat baru.
-- __HASH_SEJAHTERA__, __HASH_PRIMA__, __HASH_MANDIRI__ dan __HASH_GUDANG__ diganti oleh skrip setup
-- dengan hash bcrypt dari kata sandi demo (lihat README).

INSERT INTO categories (id, slug, name, description, photo, photo_zoom, photo_x, photo_y, sort_order) VALUES
 (1, 'gips',   'Gips',            'Dental stone dan plaster untuk model kerja, model studi, dan die. Semua stok tersimpan di gudang Medan.', '/img/gips.jpg', 1.90, 0.72, 0.73, 1),
 (2, 'wax',    'Wax',             'Wax sheet, base plate, dan inlay wax untuk pola dan gigi tiruan.', '/img/wax.jpg', 1.55, 0.63, 0.37, 2),
 (3, 'bur',    'Bur & Disk',      'Bur diamond dan tungsten carbide untuk pengerjaan lab.', '/img/bur.jpg', 1.10, 0.55, 0.45, 3),
 (4, 'pmma',   'PMMA & Zirkonia', 'Disk PMMA dan zirkonia 98 mm untuk milling CAD/CAM.', '/img/pmma.jpg', 1.00, 0.50, 0.50, 4),
 (5, 'cetak',  'Bahan Cetak',     'Alginat dan silikon untuk mencetak rahang.', '/img/alginat.jpg', 1.00, 0.50, 0.50, 5),
 (6, 'sarung', 'Sarung Tangan',   'Sarung tangan nitril dan lateks sekali pakai.', '/img/sarung-tangan.jpg', 1.00, 0.50, 0.50, 6),
 (7, 'poles',  'Poles',           'Pasta dan sikat poles untuk akrilik dan logam.', '/img/poles.jpg', 1.00, 0.50, 0.50, 7);

INSERT INTO shipping_methods (code, name, eta, cost, sort_order) VALUES
 ('instan',  'Kurir instan dalam kota', 'Tiba hari ini, 17.00 sampai 20.00', 25000, 1),
 ('reguler', 'Reguler Medan dan sekitarnya', 'Tiba besok', 15000, 2),
 ('luar',    'Ekspedisi luar zona', '2 sampai 4 hari kerja', 32000, 3);

INSERT INTO products (id, code, name, short_name, brand, category_id, type_label, price, subscriber_price, unit, stock, restock_date, preorder, headline, description, uses, specs, photo, photo_zoom, photo_x, photo_y, popularity) VALUES
 (1, 'GP-IV-5G', 'Gips Tipe IV Die Stone 5 kg, Golden', 'Gips Tipe IV Die Stone 5 kg', 'Gipsona', 1, 'Tipe IV, die stone', 185000, 176000, 'ember', 24, NULL, 0,
  'Die stone untuk model kerja yang presisi',
  'Gips tipe IV dengan kekerasan tinggi untuk die dan model kerja mahkota serta jembatan. Ekspansi setting yang rendah menjaga dimensi model tetap akurat sampai tahap finishing, dan permukaannya cukup halus untuk dipindai.',
  JSON_ARRAY('Die mahkota dan jembatan', 'Inlay dan onlay', 'Model implan', 'Model untuk dipindai'),
  JSON_ARRAY(JSON_ARRAY('Klasifikasi', 'ISO 6873 Tipe 4'), JSON_ARRAY('Rasio air dan bubuk', '20 ml untuk 100 g'), JSON_ARRAY('Waktu kerja', '5 sampai 6 menit'), JSON_ARRAY('Waktu setting', '10 sampai 12 menit'), JSON_ARRAY('Ekspansi setting', '0,08%'), JSON_ARRAY('Kuat tekan 1 jam', '45 MPa'), JSON_ARRAY('Warna', 'Golden brown')),
  '/img/gips.jpg', 1.90, 0.72, 0.73, 96),
 (2, 'GP-IV-5B', 'Gips Tipe IV Die Stone 5 kg, Biru', 'Gips Tipe IV Die Stone 5 kg Biru', 'Kristalit', 1, 'Tipe IV, die stone', 198000, 189000, 'ember', 12, NULL, 0,
  'Die stone biru dengan kontras tinggi',
  'Warna biru memudahkan teknisi membaca margin preparasi. Kekerasan tinggi dan ekspansi rendah untuk die mahkota, jembatan, dan inlay.',
  JSON_ARRAY('Die mahkota dan jembatan', 'Inlay dan onlay', 'Model untuk dipindai'),
  JSON_ARRAY(JSON_ARRAY('Klasifikasi', 'ISO 6873 Tipe 4'), JSON_ARRAY('Rasio air dan bubuk', '21 ml untuk 100 g'), JSON_ARRAY('Waktu kerja', '5 menit'), JSON_ARRAY('Waktu setting', '11 menit'), JSON_ARRAY('Ekspansi setting', '0,09%'), JSON_ARRAY('Warna', 'Biru')),
  '/img/gips.jpg', 1.60, 0.30, 0.25, 41),
 (3, 'GP-III-5', 'Gips Tipe III Dental Stone 5 kg', 'Gips Tipe III Dental Stone 5 kg', 'Gipsona', 1, 'Tipe III, stone', 142000, 136000, 'ember', 31, NULL, 0,
  'Dental stone serbaguna untuk model kerja',
  'Gips tipe III untuk model kerja gigi tiruan lepasan, model antagonis, dan artikulasi. Mudah diaduk dan cepat dilepas dari cetakan.',
  JSON_ARRAY('Model kerja gigi tiruan', 'Model antagonis', 'Artikulasi'),
  JSON_ARRAY(JSON_ARRAY('Klasifikasi', 'ISO 6873 Tipe 3'), JSON_ARRAY('Rasio air dan bubuk', '28 ml untuk 100 g'), JSON_ARRAY('Waktu kerja', '6 sampai 8 menit'), JSON_ARRAY('Waktu setting', '12 menit'), JSON_ARRAY('Warna', 'Kuning')),
  '/img/model-gips.jpg', 1.05, 0.50, 0.50, 52),
 (4, 'GP-II-10', 'Gips Tipe II Plaster 10 kg', 'Gips Tipe II Plaster 10 kg', 'Duralab', 1, 'Tipe II, plaster', 118000, NULL, 'sak', 5, NULL, 0,
  'Plaster untuk model studi dan mounting',
  'Plaster tipe II untuk model studi, mounting artikulator, dan flasking. Harga hemat untuk pemakaian rutin.',
  JSON_ARRAY('Model studi', 'Mounting artikulator', 'Flasking'),
  JSON_ARRAY(JSON_ARRAY('Klasifikasi', 'ISO 6873 Tipe 2'), JSON_ARRAY('Rasio air dan bubuk', '45 ml untuk 100 g'), JSON_ARRAY('Waktu setting', '9 menit'), JSON_ARRAY('Warna', 'Putih')),
  '/img/gips.jpg', 1.30, 0.55, 0.55, 30),
 (5, 'GP-V-3', 'Gips Tipe V Ekspansi Tinggi 3 kg', 'Gips Tipe V Ekspansi Tinggi 3 kg', 'Kristalit', 1, 'Tipe V, ekspansi tinggi', 265000, NULL, 'ember', 3, NULL, 0,
  'Die stone ekspansi tinggi untuk logam dasar',
  'Gips tipe V dengan ekspansi setting tinggi untuk mengompensasi penyusutan logam dasar pada mahkota dan jembatan cor.',
  JSON_ARRAY('Mahkota logam dasar', 'Jembatan cor'),
  JSON_ARRAY(JSON_ARRAY('Klasifikasi', 'ISO 6873 Tipe 5'), JSON_ARRAY('Ekspansi setting', '0,16%'), JSON_ARRAY('Kuat tekan 1 jam', '52 MPa'), JSON_ARRAY('Warna', 'Abu muda')),
  '/img/model-gips.jpg', 1.20, 0.50, 0.45, 18),
 (6, 'GP-OR-5', 'Gips Ortodonti Putih 5 kg', 'Gips Ortodonti Putih 5 kg', 'Duralab', 1, 'Tipe III, stone', 156000, NULL, 'ember', 0, DATE_ADD(CURDATE(), INTERVAL 5 DAY), 1,
  'Gips putih bersih untuk model ortodonti',
  'Gips putih dengan permukaan halus dan mengilap untuk model studi ortodonti dan presentasi ke pasien.',
  JSON_ARRAY('Model studi ortodonti', 'Model presentasi'),
  JSON_ARRAY(JSON_ARRAY('Klasifikasi', 'ISO 6873 Tipe 3'), JSON_ARRAY('Waktu setting', '10 menit'), JSON_ARRAY('Warna', 'Putih')),
  '/img/gips.jpg', 1.50, 0.70, 0.40, 22),
 (7, 'WX-05', 'Wax Sheet 0,5 mm, isi 250 g', 'Wax Sheet 0,5 mm', 'Waxwell', 2, NULL, 95000, 91000, 'kotak', 6, NULL, 0,
  'Wax sheet tipis untuk pola rangka',
  'Wax sheet merah muda setebal 0,5 mm untuk pola rangka logam dan gigi tiruan kerangka. Lentur di suhu ruang dan terbakar bersih.',
  JSON_ARRAY('Pola rangka logam', 'Spacer', 'Relief'),
  JSON_ARRAY(JSON_ARRAY('Tebal', '0,5 mm'), JSON_ARRAY('Isi', '250 g'), JSON_ARRAY('Titik leleh', '62 sampai 64 derajat C'), JSON_ARRAY('Warna', 'Merah muda')),
  '/img/wax.jpg', 1.55, 0.63, 0.37, 74),
 (8, 'WX-BP', 'Wax Base Plate Merah, isi 500 g', 'Wax Base Plate Merah', 'Waxwell', 2, NULL, 78000, NULL, 'kotak', 22, NULL, 0,
  'Base plate untuk gigi tiruan lepasan',
  'Wax base plate merah untuk galangan gigit dan penyusunan gigi tiruan lepasan.',
  JSON_ARRAY('Galangan gigit', 'Penyusunan gigi'),
  JSON_ARRAY(JSON_ARRAY('Tebal', '1,5 mm'), JSON_ARRAY('Isi', '500 g'), JSON_ARRAY('Warna', 'Merah')),
  '/img/wax.jpg', 1.20, 0.50, 0.50, 34),
 (9, 'WX-IN', 'Inlay Wax Biru 40 g', 'Inlay Wax Biru 40 g', 'Dentwax', 2, NULL, 64000, NULL, 'pcs', 15, NULL, 0,
  'Inlay wax keras untuk pola presisi',
  'Inlay wax biru yang keras dan mudah diukir untuk pola inlay, onlay, dan mahkota.',
  JSON_ARRAY('Pola inlay dan onlay', 'Pola mahkota'),
  JSON_ARRAY(JSON_ARRAY('Isi', '40 g'), JSON_ARRAY('Warna', 'Biru')),
  '/img/wax.jpg', 1.80, 0.70, 0.30, 12),
 (10, 'BR-D10', 'Bur Diamond Set 10 pcs', 'Bur Diamond Set 10 pcs', 'Densbur', 3, NULL, 385000, 370000, 'set', 18, NULL, 0,
  'Set bur diamond untuk trimming dan finishing',
  'Sepuluh bentuk bur diamond untuk trimming, contouring, dan finishing restorasi di lab.',
  JSON_ARRAY('Trimming', 'Contouring', 'Finishing'),
  JSON_ARRAY(JSON_ARRAY('Isi', '10 pcs'), JSON_ARRAY('Shank', 'HP 2,35 mm'), JSON_ARRAY('Grit', 'Medium')),
  '/img/bur.jpg', 1.10, 0.55, 0.45, 58),
 (11, 'BR-TC5', 'Bur Tungsten Carbide Lab, 5 pcs', 'Bur Tungsten Carbide 5 pcs', 'Densbur', 3, NULL, 240000, NULL, 'set', 9, NULL, 0,
  'Bur carbide untuk akrilik dan logam',
  'Bur tungsten carbide untuk memotong dan merapikan akrilik serta logam.',
  JSON_ARRAY('Akrilik', 'Logam'),
  JSON_ARRAY(JSON_ARRAY('Isi', '5 pcs'), JSON_ARRAY('Shank', 'HP 2,35 mm')),
  '/img/bur.jpg', 1.40, 0.45, 0.50, 20),
 (12, 'PM-98', 'Disk PMMA 98 mm, shade A2', 'Disk PMMA 98 mm', 'Polidisk', 4, NULL, 420000, 400000, 'pcs', 4, NULL, 0,
  'Disk PMMA untuk mahkota sementara',
  'Disk PMMA 98 mm untuk mahkota dan jembatan sementara hasil milling.',
  JSON_ARRAY('Mahkota sementara', 'Jembatan sementara', 'Mockup'),
  JSON_ARRAY(JSON_ARRAY('Diameter', '98 mm'), JSON_ARRAY('Tebal', '20 mm'), JSON_ARRAY('Shade', 'A2')),
  '/img/pmma.jpg', 1.10, 0.50, 0.50, 66),
 (13, 'ZR-98-14', 'Disk Zirkonia 98 mm, tebal 14 mm', 'Disk Zirkonia 98 mm', 'Zircos', 4, NULL, 1350000, NULL, 'pcs', 7, NULL, 0,
  'Zirkonia multilayer untuk mahkota permanen',
  'Disk zirkonia multilayer 98 mm untuk mahkota dan jembatan permanen.',
  JSON_ARRAY('Mahkota permanen', 'Jembatan permanen'),
  JSON_ARRAY(JSON_ARRAY('Diameter', '98 mm'), JSON_ARRAY('Tebal', '14 mm'), JSON_ARRAY('Kekuatan lentur', '1.100 MPa')),
  '/img/pmma.jpg', 1.60, 0.30, 0.55, 28),
 (14, 'PM-98-PK', 'Disk PMMA 98 mm, pink gingiva', 'Disk PMMA 98 mm Pink', 'Polidisk', 4, NULL, 435000, NULL, 'pcs', 6, NULL, 0,
  'PMMA warna gingiva',
  'Disk PMMA merah muda untuk bagian gingiva gigi tiruan dan model implan.',
  JSON_ARRAY('Gingiva gigi tiruan', 'Model implan'),
  JSON_ARRAY(JSON_ARRAY('Diameter', '98 mm'), JSON_ARRAY('Tebal', '25 mm'), JSON_ARRAY('Warna', 'Pink gingiva')),
  '/img/pmma.jpg', 1.60, 0.75, 0.55, 15),
 (15, 'AL-01', 'Alginat Normal Set 1 kg', 'Alginat Normal Set 1 kg', 'Algimix', 5, NULL, 78000, NULL, 'pack', 0, DATE_ADD(CURDATE(), INTERVAL 3 DAY), 1,
  'Alginat untuk cetakan studi',
  'Alginat normal set dengan waktu kerja cukup untuk mencetak satu rahang penuh.',
  JSON_ARRAY('Cetakan studi', 'Cetakan antagonis'),
  JSON_ARRAY(JSON_ARRAY('Isi', '1 kg'), JSON_ARRAY('Waktu kerja', '2 menit'), JSON_ARRAY('Waktu setting', '3 menit 30 detik')),
  '/img/alginat.jpg', 1.10, 0.50, 0.50, 60),
 (16, 'AL-FS', 'Alginat Fast Set 1 kg', 'Alginat Fast Set 1 kg', 'Algimix', 5, NULL, 82000, NULL, 'pack', 14, NULL, 0,
  'Alginat cepat untuk pasien anak',
  'Alginat fast set untuk mempersingkat waktu cetak.',
  JSON_ARRAY('Cetakan pasien anak', 'Cetakan cepat'),
  JSON_ARRAY(JSON_ARRAY('Isi', '1 kg'), JSON_ARRAY('Waktu setting', '1 menit 45 detik')),
  '/img/alginat.jpg', 1.30, 0.40, 0.50, 24),
 (17, 'SL-PT', 'Silikon Putty Cetak 2 x 300 ml', 'Silikon Putty 2 x 300 ml', 'Elastik', 5, NULL, 310000, NULL, 'set', 8, NULL, 0,
  'Silikon putty untuk cetakan presisi',
  'Silikon adisi konsistensi putty untuk cetakan dua tahap.',
  JSON_ARRAY('Cetakan presisi', 'Index'),
  JSON_ARRAY(JSON_ARRAY('Isi', '2 x 300 ml'), JSON_ARRAY('Jenis', 'Silikon adisi')),
  '/img/alginat.jpg', 1.50, 0.60, 0.40, 16),
 (18, 'ST-NM', 'Sarung Tangan Nitril M, isi 100', 'Sarung Tangan Nitril M', 'Safeglove', 6, NULL, 92000, NULL, 'kotak', 40, NULL, 0,
  'Nitril bebas lateks',
  'Sarung tangan nitril ukuran M tanpa bedak, aman untuk yang alergi lateks.',
  JSON_ARRAY('Pekerjaan lab', 'Pemeriksaan klinik'),
  JSON_ARRAY(JSON_ARRAY('Ukuran', 'M'), JSON_ARRAY('Isi', '100 pcs'), JSON_ARRAY('Bedak', 'Tanpa bedak')),
  '/img/sarung-tangan.jpg', 1.05, 0.50, 0.50, 45),
 (19, 'ST-LS', 'Sarung Tangan Lateks S, isi 100', 'Sarung Tangan Lateks S', 'Safeglove', 6, NULL, 68000, NULL, 'kotak', 25, NULL, 0,
  'Lateks ekonomis',
  'Sarung tangan lateks ukuran S dengan sedikit bedak.',
  JSON_ARRAY('Pekerjaan lab'),
  JSON_ARRAY(JSON_ARRAY('Ukuran', 'S'), JSON_ARRAY('Isi', '100 pcs')),
  '/img/sarung-tangan.jpg', 1.40, 0.40, 0.50, 19),
 (20, 'PL-AC', 'Pasta Poles Akrilik 100 g', 'Pasta Poles Akrilik 100 g', 'Polimax', 7, NULL, 128000, NULL, 'pcs', 16, NULL, 0,
  'Kilap tinggi untuk akrilik',
  'Pasta poles untuk tahap akhir gigi tiruan akrilik.',
  JSON_ARRAY('Gigi tiruan akrilik', 'Plat ortodonti'),
  JSON_ARRAY(JSON_ARRAY('Isi', '100 g')),
  '/img/poles.jpg', 1.05, 0.50, 0.50, 26),
 (21, 'PL-SB', 'Sikat Poles Lab, isi 12', 'Sikat Poles Lab isi 12', 'Polimax', 7, NULL, 54000, NULL, 'pak', 30, NULL, 0,
  'Sikat poles untuk mesin poles',
  'Sikat bulu untuk mesin poles lab.',
  JSON_ARRAY('Poles akrilik', 'Poles logam'),
  JSON_ARRAY(JSON_ARRAY('Isi', '12 pcs')),
  '/img/poles.jpg', 1.50, 0.50, 0.60, 14);

-- Pengguna demo
INSERT INTO users (id, account_type, org_name, pic_name, phone, email, city_zone, address, password_hash, is_subscriber, role) VALUES
 (1, 'lab', 'Lab Gigi Sejahtera', 'Andi Pratama', '081234567890', 'lab.sejahtera@gmail.com', 'Medan Baru, zona 1', 'Jl. Sei Batang Hari No. 12, Medan Baru, 20154', '__HASH_SEJAHTERA__', 1, 'pelanggan'),
 (2, 'lab', 'Lab Dental Prima', 'Rina Lubis', '081377788899', 'prima.lab@gmail.com', 'Binjai, zona 2', 'Jl. Sudirman No. 8, Binjai', '__HASH_PRIMA__', 0, 'pelanggan'),
 (3, 'klinik', 'Klinik Gigi Mandiri', 'drg. Sari Nasution', '082166655544', 'klinik.mandiri@gmail.com', 'Medan Kota, zona 1', 'Jl. Gajah Mada No. 21, Medan', '__HASH_MANDIRI__', 0, 'pelanggan'),
 (4, 'lab', 'Gudang DentaStok', 'Admin Gudang', '081100000000', 'gudang@dentastok.id', 'Medan Kota, zona 1', NULL, '__HASH_GUDANG__', 0, 'gudang');

-- Pesanan. Kolom subtotal, discount, total, item_count dihitung ulang di bagian bawah.
INSERT INTO orders (id, invoice_no, user_id, status, recipient_name, phone, address, city_zone, shipping_code, shipping_name, shipping_eta, shipping_cost, payment_method, payment_detail, subtotal, discount, total, item_count, resi, created_at, paid_at, shipped_at, delivered_at, received_by) VALUES
 (1,  CONCAT('INV/', DATE_FORMAT(NOW() - INTERVAL 182 DAY, '%Y/%m'), '/0031'), 1, 'selesai', 'Andi Pratama', '081234567890', 'Jl. Sei Batang Hari No. 12, Medan Baru, 20154', 'Medan Baru, zona 1', 'reguler', 'Reguler Medan dan sekitarnya', 'Tiba besok', 15000, 'va', 'BCA', 0, 0, 0, 0, 'JNE REG 0012 3301 1104', NOW() - INTERVAL 182 DAY, NOW() - INTERVAL 182 DAY, NOW() - INTERVAL 181 DAY, NOW() - INTERVAL 180 DAY, 'Andi Pratama'),
 (2,  CONCAT('INV/', DATE_FORMAT(NOW() - INTERVAL 152 DAY, '%Y/%m'), '/0047'), 1, 'selesai', 'Andi Pratama', '081234567890', 'Jl. Sei Batang Hari No. 12, Medan Baru, 20154', 'Medan Baru, zona 1', 'reguler', 'Reguler Medan dan sekitarnya', 'Tiba besok', 15000, 'va', 'BCA', 0, 0, 0, 0, 'JNE REG 0012 4410 2207', NOW() - INTERVAL 152 DAY, NOW() - INTERVAL 152 DAY, NOW() - INTERVAL 151 DAY, NOW() - INTERVAL 150 DAY, 'Andi Pratama'),
 (3,  CONCAT('INV/', DATE_FORMAT(NOW() - INTERVAL 122 DAY, '%Y/%m'), '/0062'), 1, 'selesai', 'Andi Pratama', '081234567890', 'Jl. Sei Batang Hari No. 12, Medan Baru, 20154', 'Medan Baru, zona 1', 'reguler', 'Reguler Medan dan sekitarnya', 'Tiba besok', 15000, 'qris', '', 0, 0, 0, 0, 'JNE REG 0012 5520 3318', NOW() - INTERVAL 122 DAY, NOW() - INTERVAL 122 DAY, NOW() - INTERVAL 121 DAY, NOW() - INTERVAL 120 DAY, 'Andi Pratama'),
 (4,  CONCAT('INV/', DATE_FORMAT(NOW() - INTERVAL 92 DAY, '%Y/%m'), '/0078'), 1, 'selesai', 'Andi Pratama', '081234567890', 'Jl. Sei Batang Hari No. 12, Medan Baru, 20154', 'Medan Baru, zona 1', 'reguler', 'Reguler Medan dan sekitarnya', 'Tiba besok', 15000, 'va', 'BCA', 0, 0, 0, 0, 'JNE REG 0012 6631 4429', NOW() - INTERVAL 92 DAY, NOW() - INTERVAL 92 DAY, NOW() - INTERVAL 91 DAY, NOW() - INTERVAL 90 DAY, 'Andi Pratama'),
 (5,  CONCAT('INV/', DATE_FORMAT(NOW() - INTERVAL 78 DAY, '%Y/%m'), '/0093'), 1, 'selesai', 'Andi Pratama', '081234567890', 'Jl. Sei Batang Hari No. 12, Medan Baru, 20154', 'Medan Baru, zona 1', 'reguler', 'Reguler Medan dan sekitarnya', 'Tiba besok', 15000, 'va', 'BCA', 0, 0, 0, 0, 'JNE REG 0012 7742 5530', NOW() - INTERVAL 78 DAY, NOW() - INTERVAL 78 DAY, NOW() - INTERVAL 77 DAY, NOW() - INTERVAL 77 DAY, 'Andi Pratama'),
 (6,  CONCAT('INV/', DATE_FORMAT(NOW() - INTERVAL 63 DAY, '%Y/%m'), '/0121'), 1, 'selesai', 'Andi Pratama', '081234567890', 'Jl. Sei Batang Hari No. 12, Medan Baru, 20154', 'Medan Baru, zona 1', 'reguler', 'Reguler Medan dan sekitarnya', 'Tiba besok', 15000, 'va', 'BCA', 0, 0, 0, 0, 'JNE REG 0012 8853 6641', NOW() - INTERVAL 63 DAY, NOW() - INTERVAL 63 DAY, NOW() - INTERVAL 62 DAY, NOW() - INTERVAL 62 DAY, 'Andi Pratama'),
 (7,  CONCAT('INV/', DATE_FORMAT(NOW() - INTERVAL 32 DAY, '%Y/%m'), '/0135'), 1, 'selesai', 'Andi Pratama', '081234567890', 'Jl. Sei Batang Hari No. 12, Medan Baru, 20154', 'Medan Baru, zona 1', 'instan', 'Kurir instan dalam kota', 'Tiba hari ini, 17.00 sampai 20.00', 25000, 'va', 'BCA', 0, 0, 0, 0, NULL, NOW() - INTERVAL 32 DAY, NOW() - INTERVAL 32 DAY, NOW() - INTERVAL 32 DAY, NOW() - INTERVAL 32 DAY, 'Andi Pratama'),
 (8,  CONCAT('INV/', DATE_FORMAT(NOW() - INTERVAL 2 DAY, '%Y/%m'), '/0148'), 1, 'dikirim', 'Andi Pratama', '081234567890', 'Jl. Sei Batang Hari No. 12, Medan Baru, 20154', 'Medan Baru, zona 1', 'reguler', 'Reguler Medan dan sekitarnya', 'Tiba besok', 15000, 'va', 'BCA', 0, 0, 0, 0, 'JNE REG 0012 8841 5520', NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 1 DAY, NULL, NULL),
 (9,  CONCAT('INV/', DATE_FORMAT(NOW() - INTERVAL 50 DAY, '%Y/%m'), '/0128'), 2, 'selesai', 'Rina Lubis', '081377788899', 'Jl. Sudirman No. 8, Binjai', 'Binjai, zona 2', 'luar', 'Ekspedisi luar zona', '2 sampai 4 hari kerja', 32000, 'qris', '', 0, 0, 0, 0, 'JNT EZ 1203 9981', NOW() - INTERVAL 50 DAY, NOW() - INTERVAL 50 DAY, NOW() - INTERVAL 49 DAY, NOW() - INTERVAL 47 DAY, 'Rina Lubis'),
 (10, CONCAT('INV/', DATE_FORMAT(NOW() - INTERVAL 40 DAY, '%Y/%m'), '/0131'), 3, 'selesai', 'drg. Sari Nasution', '082166655544', 'Jl. Gajah Mada No. 21, Medan', 'Medan Kota, zona 1', 'reguler', 'Reguler Medan dan sekitarnya', 'Tiba besok', 15000, 'tempo', '', 0, 0, 0, 0, 'JNE REG 0012 8120 4471', NOW() - INTERVAL 40 DAY, NOW() - INTERVAL 40 DAY, NOW() - INTERVAL 39 DAY, NOW() - INTERVAL 38 DAY, 'drg. Sari Nasution');

-- Isi pesanan (harga diambil dari harga biasa produk)
INSERT INTO order_items (order_id, product_id, product_code, product_name, short_name, unit, price, qty)
SELECT o.order_id, p.id, p.code, p.name, p.short_name, p.unit, p.price, o.qty
FROM (
  SELECT 1 AS order_id, 'GP-IV-5G' AS code, 2 AS qty UNION ALL
  SELECT 1, 'WX-05', 3 UNION ALL
  SELECT 2, 'GP-IV-5G', 2 UNION ALL SELECT 2, 'BR-D10', 1 UNION ALL SELECT 2, 'ST-NM', 2 UNION ALL
  SELECT 3, 'GP-IV-5G', 2 UNION ALL SELECT 3, 'WX-05', 3 UNION ALL SELECT 3, 'AL-01', 2 UNION ALL
  SELECT 4, 'GP-IV-5G', 2 UNION ALL SELECT 4, 'PM-98', 1 UNION ALL SELECT 4, 'BR-D10', 1 UNION ALL
  SELECT 5, 'AL-01', 3 UNION ALL SELECT 5, 'PL-AC', 2 UNION ALL
  SELECT 6, 'GP-III-5', 2 UNION ALL SELECT 6, 'BR-D10', 1 UNION ALL SELECT 6, 'ST-NM', 4 UNION ALL SELECT 6, 'WX-05', 3 UNION ALL SELECT 6, 'AL-01', 2 UNION ALL
  SELECT 7, 'GP-IV-5G', 2 UNION ALL SELECT 7, 'WX-05', 3 UNION ALL
  SELECT 8, 'GP-IV-5G', 2 UNION ALL SELECT 8, 'WX-05', 3 UNION ALL SELECT 8, 'PM-98', 1 UNION ALL
  SELECT 9, 'GP-IV-5G', 3 UNION ALL SELECT 9, 'GP-III-5', 2 UNION ALL
  SELECT 10, 'GP-IV-5G', 2 UNION ALL SELECT 10, 'BR-D10', 1
) o
JOIN products p ON p.code = o.code;

-- Hitung ringkasan pesanan: diskon langganan hanya untuk akun langganan
UPDATE orders o
JOIN (
  SELECT oi.order_id,
         SUM(oi.price * oi.qty) AS subtotal,
         SUM(oi.qty) AS item_count,
         SUM(CASE WHEN u.is_subscriber = 1 AND p.subscriber_price IS NOT NULL
                  THEN (oi.price - p.subscriber_price) * oi.qty ELSE 0 END) AS discount
  FROM order_items oi
  JOIN orders o2 ON o2.id = oi.order_id
  JOIN users u ON u.id = o2.user_id
  JOIN products p ON p.id = oi.product_id
  GROUP BY oi.order_id
) t ON t.order_id = o.id
SET o.subtotal = t.subtotal,
    o.item_count = t.item_count,
    o.discount = t.discount,
    o.total = t.subtotal + o.shipping_cost - t.discount;

-- Ulasan yang sudah tampil
INSERT INTO reviews (id, order_id, product_id, user_id, rating, body, tags, status, created_at) VALUES
 (1, 7, 1, 1, 5, 'Hasil die keras dan tajam, cocok untuk dipindai. Pengiriman tiba di hari yang sama.', JSON_ARRAY('Sesuai deskripsi', 'Tiba tepat waktu'), 'tampil', NOW() - INTERVAL 31 DAY),
 (2, 9, 1, 2, 5, 'Waktu kerja cukup panjang untuk menuang beberapa cetakan sekaligus.', JSON_ARRAY('Sesuai deskripsi', 'Kemasan aman'), 'tampil', NOW() - INTERVAL 45 DAY),
 (3, 10, 1, 3, 4, 'Kekerasannya bagus. Ember sedikit penyok saat tiba, tapi isinya aman.', JSON_ARRAY('Sesuai deskripsi'), 'tampil', NOW() - INTERVAL 37 DAY),
 (4, 9, 3, 2, 5, 'Mudah diaduk dan cepat lepas dari cetakan.', JSON_ARRAY('Harga sepadan'), 'tampil', NOW() - INTERVAL 45 DAY);

INSERT INTO review_photos (review_id, path, sort_order) VALUES
 (1, '/img/model-gips.jpg', 0), (1, '/img/gips.jpg', 1),
 (2, '/img/gips.jpg', 0),
 (3, '/img/model-gips.jpg', 0),
 (4, '/img/model-gips.jpg', 0);

-- Keranjang Lab Gigi Sejahtera, sama seperti di mockup
INSERT INTO cart_items (user_id, product_id, qty) VALUES (1, 1, 2), (1, 7, 3), (1, 12, 1);

-- Tanggal bergabung akun demo
UPDATE users SET created_at = NOW() - INTERVAL 200 DAY WHERE id IN (1, 4);
UPDATE users SET created_at = NOW() - INTERVAL 70 DAY WHERE id IN (2, 3);
