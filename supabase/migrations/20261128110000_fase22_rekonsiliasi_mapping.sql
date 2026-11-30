-- ============================================================
-- FASE 22 — REKONSILIASI MAPPING SUMBER (sesuai kondisi live)
-- Memaksa tabel mapping kembali ke kondisi persis sebelum reset,
-- agar `supabase db reset` TIDAK mengubah setingan mapping user.
-- ============================================================

INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT v.k, v.j, a.id, v.src
FROM (VALUES
    ('Bayar', 'debet', '210016', 'potongan'),
    ('BBM', 'kredit', '520001', 'realisasi_saku_item'),
    ('BONUS', 'kredit', '520009', 'premi_driver'),
    ('ETOLL', 'kredit', '520004', 'realisasi_saku_item'),
    ('Jaminan Driver', 'debet', '210014', 'potongan'),
    ('Jaminan Driver', 'kredit', '210014', NULL),
    ('Kas Keluar', 'kredit', '111001', NULL),
    ('Kas Masuk', 'debet', '111001', NULL),
    ('Klaim BBM', 'debet', '520001', 'potongan'),
    ('Klaim Etoll', 'debet', '520004', 'potongan'),
    ('Klaim Laka', 'debet', '210016', 'potongan'),
    ('MAKAN', 'kredit', '520002', 'realisasi_saku_item'),
    ('PARKIR', 'kredit', '520003', 'realisasi_saku_item'),
    ('PERPAL', 'kredit', '520011', 'perpal'),
    ('Piutang Driver', 'debet', '210016', 'potongan'),
    ('Piutang Driver', 'kredit', '210016', NULL),
    ('Piutang Hp', 'debet', '210016', 'potongan'),
    ('PREMI', 'kredit', '520009', 'premi_driver'),
    ('REALISASI_SAKU', 'debet', '113003', 'realisasi_saku_header'),
    ('SISA', 'debet', '113003', 'realisasi_saku_sisa'),
    ('UANG_SAKU', 'kredit', '113003', 'uang_saku_driver')
) AS v(k, j, code, src)
JOIN public.accounts a ON a.code = v.code
ON CONFLICT (kategori, jenis_transaksi) DO UPDATE
  SET account_id = EXCLUDED.account_id,
      sumber_tabel = EXCLUDED.sumber_tabel;
