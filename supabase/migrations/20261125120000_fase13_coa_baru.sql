-- ============================================================
-- FASE 13 - IMPORT COA BARU (dari COA_Shuttle.xlsx)
-- ============================================================

INSERT INTO public.accounts (id, code, name, scope, type, account_type, category_code, normal_balance, level, is_posting, is_summary, is_active, parent_id, parent_account_id)
VALUES
(gen_random_uuid(), '100000', 'AKTIVA', 'GLOBAL', 'asset', 'OTHER', 'ASSET', 'D', 1, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '110000', 'AKTIVA LANCAR', 'GLOBAL', 'asset', 'OTHER', 'ASSET', 'D', 2, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '111000', 'KAS', 'GLOBAL', 'asset', 'CASH', 'ASSET', 'D', 3, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '111001', 'Kas Shuttle', 'GLOBAL', 'asset', 'CASH', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '111002', 'Cash Advance', 'GLOBAL', 'asset', 'CASH', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '111003', 'Petty Cash Outlet Jombor', 'GLOBAL', 'asset', 'CASH', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '111004', 'Petty Cash Outlet SEMARANG', 'GLOBAL', 'asset', 'CASH', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '112000', 'BANK', 'GLOBAL', 'asset', 'BANK', 'ASSET', 'D', 3, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '112001', 'BCA 1266877979 IN PT PRB', 'GLOBAL', 'asset', 'BANK', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '112002', 'BCA 1267377979 OUT PT PRB', 'GLOBAL', 'asset', 'BANK', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '112003', 'BCA 1267899789 PT PRB', 'GLOBAL', 'asset', 'BANK', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '112004', 'BCA 1268851177 PT PRB', 'GLOBAL', 'asset', 'BANK', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '112005', 'BCA 1261955577 PT PRB', 'GLOBAL', 'asset', 'BANK', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '112006', 'BCA 1261295577 PT PRB', 'GLOBAL', 'asset', 'BANK', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '112007', 'OCBC 230800008727 PT PRB', 'GLOBAL', 'asset', 'BANK', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '112008', 'OCBC 230800007927 PT PRB', 'GLOBAL', 'asset', 'BANK', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '112009', 'FLEET FLAZZ', 'GLOBAL', 'asset', 'BANK', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '113000', 'UANG MUKA', 'GLOBAL', 'asset', 'OTHER', 'ASSET', 'D', 3, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '113001', 'Uang Muka Pembelian', 'GLOBAL', 'asset', 'OTHER', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '113002', 'Uang Muka Iklan & Promosi', 'GLOBAL', 'asset', 'OTHER', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '113003', 'Uang Muka Sangu', 'GLOBAL', 'asset', 'OTHER', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '113004', 'Sewa Bangunan Dibayar di muka', 'GLOBAL', 'asset', 'OTHER', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '113005', 'Asuransi Dibayar di muka', 'GLOBAL', 'asset', 'OTHER', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '113006', 'Mceasy Dibayar di muka', 'GLOBAL', 'asset', 'OTHER', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '114000', 'PIUTANG', 'GLOBAL', 'asset', 'ACCOUNT_RECEIVABLE', 'ASSET', 'D', 3, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '114001', 'Piutang Agen', 'GLOBAL', 'asset', 'ACCOUNT_RECEIVABLE', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '114002', 'Piutang Tiketux', 'GLOBAL', 'asset', 'ACCOUNT_RECEIVABLE', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '114003', 'Piutang Traveloka', 'GLOBAL', 'asset', 'ACCOUNT_RECEIVABLE', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '114004', 'Piutang Redbus', 'GLOBAL', 'asset', 'ACCOUNT_RECEIVABLE', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '114005', 'Piutang Easybook', 'GLOBAL', 'asset', 'ACCOUNT_RECEIVABLE', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '114006', 'Piutang Komisi, Promo', 'GLOBAL', 'asset', 'ACCOUNT_RECEIVABLE', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '114007', 'Piutang Wisata', 'GLOBAL', 'asset', 'ACCOUNT_RECEIVABLE', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '114008', 'Piutang Pajak', 'GLOBAL', 'asset', 'ACCOUNT_RECEIVABLE', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '114009', 'Piutang Klaim', 'GLOBAL', 'asset', 'ACCOUNT_RECEIVABLE', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '114010', 'Piutang Karyawan', 'GLOBAL', 'asset', 'ACCOUNT_RECEIVABLE', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '114011', 'Piutang Lain-lain', 'GLOBAL', 'asset', 'ACCOUNT_RECEIVABLE', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '115000', 'PERSEDIAAN', 'GLOBAL', 'asset', 'INVENTORY', 'ASSET', 'D', 3, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '115001', 'Persediaan Makanan', 'GLOBAL', 'asset', 'INVENTORY', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '115002', 'Persediaan Minuman', 'GLOBAL', 'asset', 'INVENTORY', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '115003', 'Persediaan Kemasan', 'GLOBAL', 'asset', 'INVENTORY', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '115004', 'Persediaan Kebersihan', 'GLOBAL', 'asset', 'INVENTORY', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '115005', 'Persediaan Sparepart', 'GLOBAL', 'asset', 'INVENTORY', 'ASSET', 'D', 4, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '120000', 'AKTIVA TETAP', 'GLOBAL', 'asset', 'FIXED_ASSET', 'ASSET', 'D', 2, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '120001', 'Kendaraan Hiace', 'GLOBAL', 'asset', 'FIXED_ASSET', 'ASSET', 'D', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '120002', 'Bangunan & Meubel', 'GLOBAL', 'asset', 'FIXED_ASSET', 'ASSET', 'D', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '120003', 'Printer Thermal', 'GLOBAL', 'asset', 'FIXED_ASSET', 'ASSET', 'D', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '120004', 'HP Kantor', 'GLOBAL', 'asset', 'FIXED_ASSET', 'ASSET', 'D', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '120005', 'Inventaris Kantor', 'GLOBAL', 'asset', 'FIXED_ASSET', 'ASSET', 'D', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '120006', 'Inventaris Kantor Outlet Jombor', 'GLOBAL', 'asset', 'FIXED_ASSET', 'ASSET', 'D', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '120007', 'Inventaris Kantor Outlet Semarang', 'GLOBAL', 'asset', 'FIXED_ASSET', 'ASSET', 'D', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '120008', 'Program PR Shuttle', 'GLOBAL', 'asset', 'FIXED_ASSET', 'ASSET', 'D', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '129000', 'AKUMULASI PENYUSUTAN', 'GLOBAL', 'asset', 'ACCUMULATED_DEPRECIATION', 'ASSET', 'C', 2, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '129001', 'Akm.Penyusutan Kendaraan Hiace', 'GLOBAL', 'asset', 'ACCUMULATED_DEPRECIATION', 'ASSET', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '129002', 'Akm.Penyusutan Bangunan & Meubel', 'GLOBAL', 'asset', 'ACCUMULATED_DEPRECIATION', 'ASSET', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '129003', 'Akm.Penyusutan Inventaris', 'GLOBAL', 'asset', 'ACCUMULATED_DEPRECIATION', 'ASSET', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '200000', 'PASIVA', 'GLOBAL', 'liability', 'LIABILITY', 'LIABILITY', 'C', 1, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '210000', 'HUTANG LANCAR', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 2, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '210001', 'Hutang Supplier', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210002', 'Hutang PT PRB - Shuttle ke Direksi', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210003', 'Hutang PRK OCBC', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210004', 'Hutang Shuttle ke Logistik', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210005', 'Hutang Shuttle ke MBO', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210006', 'Hutang Gaji Staff', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210007', 'Hutang Gaji Staff ditanggung shuttle', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210008', 'Hutang ke KKB BCA (Hiace 2 unit)', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210009', 'Hutang PPh 21 & 23', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210010', 'Hutang PPh 25', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210011', 'Hutang Biaya', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210012', 'Hutang API', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210013', 'Hutang Uang Muka Penumpang', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210014', 'Hutang Jaminan Sopir Hiace', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210015', 'Hutang Premi Sopir', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210016', 'Hutang Klaim Sopir', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210017', 'Hutang Komisi Pickup', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '210018', 'Hutang Promo', 'GLOBAL', 'liability', 'ACCOUNT_PAYABLE', 'LIABILITY', 'C', 3, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '300000', 'EQUITY', 'GLOBAL', 'equity', 'EQUITY', 'EQUITY', 'C', 1, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '310001', 'Modal', 'GLOBAL', 'equity', 'EQUITY', 'EQUITY', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '310002', 'Laba/Rugi Berjalan', 'GLOBAL', 'equity', 'EQUITY', 'EQUITY', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '310003', 'Laba/Rugi Periode Sebelumnya', 'GLOBAL', 'equity', 'EQUITY', 'EQUITY', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '400000', 'PENDAPATAN', 'GLOBAL', 'revenue', 'REVENUE', 'REVENUE', 'C', 1, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '410001', 'Pendapatan Tiket Pool Jogja', 'GLOBAL', 'revenue', 'REVENUE', 'REVENUE', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '410002', 'Pendapatan Tiket Outlet Jombor', 'GLOBAL', 'revenue', 'REVENUE', 'REVENUE', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '410003', 'Pendapatan Tiket Outlet Semarang', 'GLOBAL', 'revenue', 'REVENUE', 'REVENUE', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '410004', 'Pendapatan Tiket Tiketux', 'GLOBAL', 'revenue', 'REVENUE', 'REVENUE', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '410005', 'Pendapatan Tiket Traveloka', 'GLOBAL', 'revenue', 'REVENUE', 'REVENUE', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '410006', 'Pendapatan Tiket Redbus', 'GLOBAL', 'revenue', 'REVENUE', 'REVENUE', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '410007', 'Pendapatan Tiket EasyBook', 'GLOBAL', 'revenue', 'REVENUE', 'REVENUE', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '410008', 'Pendapatan Tiket Agen', 'GLOBAL', 'revenue', 'REVENUE', 'REVENUE', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '410009', 'Pendapatan Paket Pool Jogja', 'GLOBAL', 'revenue', 'REVENUE', 'REVENUE', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '410010', 'Pendapatan Paket Outlet Jombor', 'GLOBAL', 'revenue', 'REVENUE', 'REVENUE', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '410011', 'Pendapatan Paket Outlet Semarang', 'GLOBAL', 'revenue', 'REVENUE', 'REVENUE', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '410012', 'Pendapatan Paket Agen', 'GLOBAL', 'revenue', 'REVENUE', 'REVENUE', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '410013', 'Pendapatan Usaha Lain lain', 'GLOBAL', 'revenue', 'REVENUE', 'REVENUE', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '410014', 'Potongan Poin / Reward', 'GLOBAL', 'revenue', 'REVENUE', 'REVENUE', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '410015', 'Diskon Shuttle (Promo Cashback dan Best Seat)', 'GLOBAL', 'revenue', 'REVENUE', 'REVENUE', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '500000', 'KOMISI SHUTTLE', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 1, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '510001', 'Bagi Hasil Agen', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '510002', 'Komisi Agen Penerima & Pick Up', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '510003', 'Komisi Tiketux', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '510004', 'Komisi Traveloka', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '510005', 'Komisi Redbus', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '510006', 'Komisi Easybook', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '510007', 'Komisi API OTA', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '510008', 'PPN Tiketux', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '510009', 'Fee Pembayaran', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '510010', 'Refund Tiket', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520000', 'VARIABLE COST', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 1, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '520001', 'Biaya Bahan Bakar Armada', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520002', 'Biaya Makan Sopir Armada', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520003', 'Biaya Parkir Armada', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520004', 'Biaya E-toll Armada', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520005', 'Biaya Snack Pnp', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520006', 'Biaya Sparepart Armada', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520007', 'Biaya Perbaikan Armada', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520008', 'Biaya Ban Armada', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520009', 'Biaya Upah Langsung', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520010', 'Biaya Kebersihan Armada', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520011', 'Biaya Perpal', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520012', 'Biaya Perlengkapan Armada', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520013', 'Biaya Lain - lain Armada', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520014', 'Biaya Ambil Hiace', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520015', 'Biaya Bahan Bakar KIR/Service dll', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520016', 'Biaya Makan KIR', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520017', 'Biaya GPS Armada', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520018', 'Biaya Mceasy', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '520019', 'Biaya Ijin/STNK/KIR/KPS Armada', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610000', 'BIAYA ADMINISTRASI & UMUM', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 1, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '610001', 'Biaya Gaji Karyawan', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610002', 'Biaya THR & Bonus', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610003', 'Biaya BPJS TK dan Kesehatan', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610004', 'Biaya Alat Tulis Kantor', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610005', 'Biaya Stiker, Brosur, Cetakan', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610006', 'Biaya Spanduk', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610007', 'Biaya Laundry Seragam', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610008', 'Biaya Telpon Kantor', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610009', 'Biaya Iklan, Vendor Sosmed, Give Away, IG Ads', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610010', 'Biaya Sewa Kos Jepara dan Semarang', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610011', 'Biaya Bahan Bakar Kantor', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610012', 'Biaya Bahan Bakar Grandmax', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610013', 'Biaya Rating Traveloka', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610014', 'Biaya Ganti Rugi Pnp', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610015', 'Biaya Jasa Raharja', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610016', 'Biaya Support dan Maintenance Program', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610017', 'Biaya PPH 23', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610018', 'Biaya PPH Final', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610019', 'Biaya Penyusutan Hiace', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610020', 'Biaya Penyusutan Inventaris', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610021', 'Biaya Asuransi Kendaraan', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610022', 'Biaya Retribusi & Parkir', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610023', 'Biaya Seragam', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610024', 'Biaya Survey/Canvasing/Visit', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610025', 'Biaya Rumah Tangga Kantor', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610026', 'Biaya Donasi', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610027', 'Biaya Perbaikan Inventaris Kantor', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610028', 'Biaya Outlet Jombor', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610029', 'Biaya Sewa Outlet Jombor', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610030', 'Biaya Outlet Semarang', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610031', 'Biaya Sewa Outlet Semarang', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610032', 'Biaya Charge Outlet Semarang', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610033', 'Biaya Perizinan dan Legalitas', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '610034', 'Biaya Lain - lain', 'GLOBAL', 'expense', 'EXPENSE', 'EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '710000', 'PENDAPATAN DILUAR USAHA', 'GLOBAL', 'other_income', 'OTHER', 'OTHER_INCOME', 'C', 1, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '710001', 'Pendapatan Bunga Bank', 'GLOBAL', 'other_income', 'OTHER', 'OTHER_INCOME', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '710002', 'Pendapatan Lain-lain', 'GLOBAL', 'other_income', 'OTHER', 'OTHER_INCOME', 'C', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '810000', 'BIAYA DILUAR USAHA', 'GLOBAL', 'other_expense', 'OTHER', 'OTHER_EXPENSE', 'D', 1, false, true, 'true', NULL, NULL),
(gen_random_uuid(), '810001', 'Biaya Administrasi Bank', 'GLOBAL', 'other_expense', 'OTHER', 'OTHER_EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '810002', 'Biaya Pembelian Buku Bilyet Giro', 'GLOBAL', 'other_expense', 'OTHER', 'OTHER_EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '810003', 'Pembulatan Selisih Kas/Bank', 'GLOBAL', 'other_expense', 'OTHER', 'OTHER_EXPENSE', 'D', 2, true, false, 'true', NULL, NULL),
(gen_random_uuid(), '810004', 'Biaya Bunga Bank', 'GLOBAL', 'other_expense', 'OTHER', 'OTHER_EXPENSE', 'D', 2, true, false, 'true', NULL, NULL)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  account_type = EXCLUDED.account_type,
  category_code = EXCLUDED.category_code,
  normal_balance = EXCLUDED.normal_balance,
  level = EXCLUDED.level,
  is_posting = EXCLUDED.is_posting,
  is_summary = EXCLUDED.is_summary,
  is_active = true;

UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '100000'), parent_id = (SELECT id FROM public.accounts WHERE code = '100000') WHERE code = '110000' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '100000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '100000'), parent_id = (SELECT id FROM public.accounts WHERE code = '100000') WHERE code = '120000' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '100000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '100000'), parent_id = (SELECT id FROM public.accounts WHERE code = '100000') WHERE code = '129000' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '100000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '110000'), parent_id = (SELECT id FROM public.accounts WHERE code = '110000') WHERE code = '111000' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '110000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '110000'), parent_id = (SELECT id FROM public.accounts WHERE code = '110000') WHERE code = '112000' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '110000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '110000'), parent_id = (SELECT id FROM public.accounts WHERE code = '110000') WHERE code = '113000' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '110000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '110000'), parent_id = (SELECT id FROM public.accounts WHERE code = '110000') WHERE code = '114000' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '110000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '110000'), parent_id = (SELECT id FROM public.accounts WHERE code = '110000') WHERE code = '115000' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '110000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '111000'), parent_id = (SELECT id FROM public.accounts WHERE code = '111000') WHERE code = '111001' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '111000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '111000'), parent_id = (SELECT id FROM public.accounts WHERE code = '111000') WHERE code = '111002' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '111000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '111000'), parent_id = (SELECT id FROM public.accounts WHERE code = '111000') WHERE code = '111003' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '111000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '111000'), parent_id = (SELECT id FROM public.accounts WHERE code = '111000') WHERE code = '111004' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '111000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '112000'), parent_id = (SELECT id FROM public.accounts WHERE code = '112000') WHERE code = '112001' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '112000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '112000'), parent_id = (SELECT id FROM public.accounts WHERE code = '112000') WHERE code = '112002' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '112000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '112000'), parent_id = (SELECT id FROM public.accounts WHERE code = '112000') WHERE code = '112003' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '112000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '112000'), parent_id = (SELECT id FROM public.accounts WHERE code = '112000') WHERE code = '112004' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '112000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '112000'), parent_id = (SELECT id FROM public.accounts WHERE code = '112000') WHERE code = '112005' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '112000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '112000'), parent_id = (SELECT id FROM public.accounts WHERE code = '112000') WHERE code = '112006' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '112000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '112000'), parent_id = (SELECT id FROM public.accounts WHERE code = '112000') WHERE code = '112007' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '112000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '112000'), parent_id = (SELECT id FROM public.accounts WHERE code = '112000') WHERE code = '112008' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '112000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '112000'), parent_id = (SELECT id FROM public.accounts WHERE code = '112000') WHERE code = '112009' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '112000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '113000'), parent_id = (SELECT id FROM public.accounts WHERE code = '113000') WHERE code = '113001' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '113000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '113000'), parent_id = (SELECT id FROM public.accounts WHERE code = '113000') WHERE code = '113002' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '113000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '113000'), parent_id = (SELECT id FROM public.accounts WHERE code = '113000') WHERE code = '113003' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '113000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '113000'), parent_id = (SELECT id FROM public.accounts WHERE code = '113000') WHERE code = '113004' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '113000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '113000'), parent_id = (SELECT id FROM public.accounts WHERE code = '113000') WHERE code = '113005' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '113000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '113000'), parent_id = (SELECT id FROM public.accounts WHERE code = '113000') WHERE code = '113006' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '113000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '114000'), parent_id = (SELECT id FROM public.accounts WHERE code = '114000') WHERE code = '114001' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '114000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '114000'), parent_id = (SELECT id FROM public.accounts WHERE code = '114000') WHERE code = '114002' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '114000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '114000'), parent_id = (SELECT id FROM public.accounts WHERE code = '114000') WHERE code = '114003' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '114000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '114000'), parent_id = (SELECT id FROM public.accounts WHERE code = '114000') WHERE code = '114004' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '114000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '114000'), parent_id = (SELECT id FROM public.accounts WHERE code = '114000') WHERE code = '114005' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '114000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '114000'), parent_id = (SELECT id FROM public.accounts WHERE code = '114000') WHERE code = '114006' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '114000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '114000'), parent_id = (SELECT id FROM public.accounts WHERE code = '114000') WHERE code = '114007' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '114000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '114000'), parent_id = (SELECT id FROM public.accounts WHERE code = '114000') WHERE code = '114008' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '114000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '114000'), parent_id = (SELECT id FROM public.accounts WHERE code = '114000') WHERE code = '114009' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '114000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '114000'), parent_id = (SELECT id FROM public.accounts WHERE code = '114000') WHERE code = '114010' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '114000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '114000'), parent_id = (SELECT id FROM public.accounts WHERE code = '114000') WHERE code = '114011' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '114000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '115000'), parent_id = (SELECT id FROM public.accounts WHERE code = '115000') WHERE code = '115001' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '115000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '115000'), parent_id = (SELECT id FROM public.accounts WHERE code = '115000') WHERE code = '115002' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '115000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '115000'), parent_id = (SELECT id FROM public.accounts WHERE code = '115000') WHERE code = '115003' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '115000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '115000'), parent_id = (SELECT id FROM public.accounts WHERE code = '115000') WHERE code = '115004' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '115000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '115000'), parent_id = (SELECT id FROM public.accounts WHERE code = '115000') WHERE code = '115005' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '115000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '120000'), parent_id = (SELECT id FROM public.accounts WHERE code = '120000') WHERE code = '120001' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '120000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '120000'), parent_id = (SELECT id FROM public.accounts WHERE code = '120000') WHERE code = '120002' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '120000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '120000'), parent_id = (SELECT id FROM public.accounts WHERE code = '120000') WHERE code = '120003' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '120000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '120000'), parent_id = (SELECT id FROM public.accounts WHERE code = '120000') WHERE code = '120004' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '120000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '120000'), parent_id = (SELECT id FROM public.accounts WHERE code = '120000') WHERE code = '120005' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '120000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '120000'), parent_id = (SELECT id FROM public.accounts WHERE code = '120000') WHERE code = '120006' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '120000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '120000'), parent_id = (SELECT id FROM public.accounts WHERE code = '120000') WHERE code = '120007' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '120000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '120000'), parent_id = (SELECT id FROM public.accounts WHERE code = '120000') WHERE code = '120008' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '120000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '129000'), parent_id = (SELECT id FROM public.accounts WHERE code = '129000') WHERE code = '129001' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '129000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '129000'), parent_id = (SELECT id FROM public.accounts WHERE code = '129000') WHERE code = '129002' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '129000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '129000'), parent_id = (SELECT id FROM public.accounts WHERE code = '129000') WHERE code = '129003' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '129000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '200000'), parent_id = (SELECT id FROM public.accounts WHERE code = '200000') WHERE code = '210000' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '200000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210001' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210002' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210003' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210004' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210005' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210006' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210007' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210008' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210009' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210010' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210011' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210012' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210013' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210014' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210015' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210016' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210017' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '210000'), parent_id = (SELECT id FROM public.accounts WHERE code = '210000') WHERE code = '210018' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '210000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '300000'), parent_id = (SELECT id FROM public.accounts WHERE code = '300000') WHERE code = '310001' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '300000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '300000'), parent_id = (SELECT id FROM public.accounts WHERE code = '300000') WHERE code = '310002' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '300000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '300000'), parent_id = (SELECT id FROM public.accounts WHERE code = '300000') WHERE code = '310003' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '300000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '400000'), parent_id = (SELECT id FROM public.accounts WHERE code = '400000') WHERE code = '410001' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '400000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '400000'), parent_id = (SELECT id FROM public.accounts WHERE code = '400000') WHERE code = '410002' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '400000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '400000'), parent_id = (SELECT id FROM public.accounts WHERE code = '400000') WHERE code = '410003' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '400000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '400000'), parent_id = (SELECT id FROM public.accounts WHERE code = '400000') WHERE code = '410004' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '400000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '400000'), parent_id = (SELECT id FROM public.accounts WHERE code = '400000') WHERE code = '410005' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '400000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '400000'), parent_id = (SELECT id FROM public.accounts WHERE code = '400000') WHERE code = '410006' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '400000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '400000'), parent_id = (SELECT id FROM public.accounts WHERE code = '400000') WHERE code = '410007' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '400000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '400000'), parent_id = (SELECT id FROM public.accounts WHERE code = '400000') WHERE code = '410008' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '400000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '400000'), parent_id = (SELECT id FROM public.accounts WHERE code = '400000') WHERE code = '410009' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '400000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '400000'), parent_id = (SELECT id FROM public.accounts WHERE code = '400000') WHERE code = '410010' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '400000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '400000'), parent_id = (SELECT id FROM public.accounts WHERE code = '400000') WHERE code = '410011' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '400000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '400000'), parent_id = (SELECT id FROM public.accounts WHERE code = '400000') WHERE code = '410012' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '400000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '400000'), parent_id = (SELECT id FROM public.accounts WHERE code = '400000') WHERE code = '410013' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '400000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '400000'), parent_id = (SELECT id FROM public.accounts WHERE code = '400000') WHERE code = '410014' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '400000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '400000'), parent_id = (SELECT id FROM public.accounts WHERE code = '400000') WHERE code = '410015' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '400000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '500000'), parent_id = (SELECT id FROM public.accounts WHERE code = '500000') WHERE code = '510001' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '500000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '500000'), parent_id = (SELECT id FROM public.accounts WHERE code = '500000') WHERE code = '510002' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '500000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '500000'), parent_id = (SELECT id FROM public.accounts WHERE code = '500000') WHERE code = '510003' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '500000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '500000'), parent_id = (SELECT id FROM public.accounts WHERE code = '500000') WHERE code = '510004' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '500000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '500000'), parent_id = (SELECT id FROM public.accounts WHERE code = '500000') WHERE code = '510005' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '500000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '500000'), parent_id = (SELECT id FROM public.accounts WHERE code = '500000') WHERE code = '510006' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '500000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '500000'), parent_id = (SELECT id FROM public.accounts WHERE code = '500000') WHERE code = '510007' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '500000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '500000'), parent_id = (SELECT id FROM public.accounts WHERE code = '500000') WHERE code = '510008' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '500000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '500000'), parent_id = (SELECT id FROM public.accounts WHERE code = '500000') WHERE code = '510009' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '500000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '500000'), parent_id = (SELECT id FROM public.accounts WHERE code = '500000') WHERE code = '510010' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '500000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520001' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520002' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520003' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520004' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520005' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520006' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520007' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520008' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520009' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520010' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520011' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520012' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520013' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520014' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520015' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520016' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520017' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520018' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '520000'), parent_id = (SELECT id FROM public.accounts WHERE code = '520000') WHERE code = '520019' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '520000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610001' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610002' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610003' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610004' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610005' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610006' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610007' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610008' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610009' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610010' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610011' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610012' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610013' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610014' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610015' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610016' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610017' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610018' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610019' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610020' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610021' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610022' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610023' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610024' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610025' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610026' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610027' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610028' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610029' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610030' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610031' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610032' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610033' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '610000'), parent_id = (SELECT id FROM public.accounts WHERE code = '610000') WHERE code = '610034' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '610000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '710000'), parent_id = (SELECT id FROM public.accounts WHERE code = '710000') WHERE code = '710001' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '710000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '710000'), parent_id = (SELECT id FROM public.accounts WHERE code = '710000') WHERE code = '710002' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '710000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '810000'), parent_id = (SELECT id FROM public.accounts WHERE code = '810000') WHERE code = '810001' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '810000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '810000'), parent_id = (SELECT id FROM public.accounts WHERE code = '810000') WHERE code = '810002' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '810000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '810000'), parent_id = (SELECT id FROM public.accounts WHERE code = '810000') WHERE code = '810003' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '810000');
UPDATE public.accounts SET parent_account_id = (SELECT id FROM public.accounts WHERE code = '810000'), parent_id = (SELECT id FROM public.accounts WHERE code = '810000') WHERE code = '810004' AND EXISTS (SELECT 1 FROM public.accounts WHERE code = '810000');

UPDATE public.accounts SET is_active = false WHERE code IN ('A-100','A-101','A-110','A-115','A-120','E-300','L-200','L-210','R-400','R-401','X-500','X-501');


-- Perbarui mapping kas harian ke COA baru (kolom: kategori, jenis_transaksi)
UPDATE public.kas_harian_akun_mapping
   SET account_id = (SELECT id FROM public.accounts WHERE code = '111001')  -- Kas Shuttle
 WHERE kategori = 'Kas Masuk';

UPDATE public.kas_harian_akun_mapping
   SET account_id = (SELECT id FROM public.accounts WHERE code = '111001')  -- Kas Shuttle
 WHERE kategori = 'Kas Keluar';

UPDATE public.kas_harian_akun_mapping
   SET account_id = (SELECT id FROM public.accounts WHERE code = '114011')  -- Piutang Lain-lain
 WHERE kategori = 'Piutang Driver';

UPDATE public.kas_harian_akun_mapping
   SET account_id = (SELECT id FROM public.accounts WHERE code = '114011')  -- Piutang Lain-lain
 WHERE kategori = 'Jaminan Driver' AND jenis_transaksi = 'debet';

UPDATE public.kas_harian_akun_mapping
   SET account_id = (SELECT id FROM public.accounts WHERE code = '210014')  -- Hutang Jaminan Sopir Hiace
 WHERE kategori = 'Jaminan Driver' AND jenis_transaksi = 'kredit';
