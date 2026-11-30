-- ============================================================
-- FASE 17 — MAPPING SUMBER SEJATI (sumber_tabel + kategori)
-- ------------------------------------------------------------
-- Menambahkan sumber_tabel + kategori pada tabel mapping, lalu
-- melakukan seed sesuai kebutuhan user:
--   uang_saku_driver -> 113003 (Uang Muka Sangu)
--   realisasi_saku_header -> 113003
--   realisasi_saku_item BBM -> 520001, MAKAN -> 520002, PARKIR -> 520003
--   premi_driver -> 520009, perpal -> 520011
--   potongan Jaminan -> 210014, Piutang -> 210099, Klaim -> 210016
-- ============================================================

ALTER TABLE public.kas_harian_akun_mapping
  ADD COLUMN IF NOT EXISTS sumber_tabel text;

-- Indeks untuk lookup cepat
CREATE INDEX IF NOT EXISTS idx_kas_harian_akun_mapping_sumber
  ON public.kas_harian_akun_mapping (sumber_tabel, kategori);

-- ---------- seed default (idempotent, hanya jika belum ada) ----------

INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT 'UANG_SAKU', 'kredit', a.id, 'uang_saku_driver'
FROM public.accounts a WHERE a.code='113003'
ON CONFLICT DO NOTHING;

INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT 'REALISASI_SAKU', 'debet', a.id, 'realisasi_saku_header'
FROM public.accounts a WHERE a.code='113003'
ON CONFLICT DO NOTHING;

INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT 'BBM', 'kredit', a.id, 'realisasi_saku_item'
FROM public.accounts a WHERE a.code='520001'
ON CONFLICT DO NOTHING;

INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT 'MAKAN', 'kredit', a.id, 'realisasi_saku_item'
FROM public.accounts a WHERE a.code='520002'
ON CONFLICT DO NOTHING;

INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT 'PARKIR', 'kredit', a.id, 'realisasi_saku_item'
FROM public.accounts a WHERE a.code='520003'
ON CONFLICT DO NOTHING;

INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT 'ETOLL', 'kredit', a.id, 'realisasi_saku_item'
FROM public.accounts a WHERE a.code='520004'
ON CONFLICT DO NOTHING;

-- Premi & Bonus -> Upah Langsung
INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT v.kat, 'kredit', a.id, 'premi_driver'
FROM public.accounts a, (VALUES ('PREMI'),('BONUS')) v(kat)
WHERE a.code='520009'
ON CONFLICT DO NOTHING;

-- Perpal
INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT 'PERPAL', 'kredit', a.id, 'perpal'
FROM public.accounts a WHERE a.code='520011'
ON CONFLICT DO NOTHING;

-- Potongan Jaminan -> Hutang Jaminan Sopir Hiace
INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT 'Jaminan Driver', 'debet', a.id, 'potongan'
FROM public.accounts a WHERE a.code='210014'
ON CONFLICT DO NOTHING;

-- Potongan Piutang -> Hutang Klaim Sopir (disesuaikan via UI)
INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT 'Piutang Driver', 'debet', a.id, 'potongan'
FROM public.accounts a WHERE a.code='210016'
ON CONFLICT DO NOTHING;

-- Potongan Klaim Laka -> Hutang Klaim Sopir
INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT 'Klaim Laka', 'debet', a.id, 'potongan'
FROM public.accounts a WHERE a.code='210016'
ON CONFLICT DO NOTHING;

-- Potongan Klaim BBM -> Biaya Bahan Bakar (fase17)
INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT 'Klaim BBM', 'debet', a.id, 'potongan'
FROM public.accounts a WHERE a.code='520001'
ON CONFLICT DO NOTHING;

-- Potongan Klaim Etoll -> Biaya E-toll
INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT 'Klaim Etoll', 'debet', a.id, 'potongan'
FROM public.accounts a WHERE a.code='520004'
ON CONFLICT DO NOTHING;

-- Potongan Bayar -> Hutang Klaim Sopir (disesuaikan via UI)
INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT 'Bayar', 'debet', a.id, 'potongan'
FROM public.accounts a WHERE a.code='210016'
ON CONFLICT DO NOTHING;

-- Potongan Piutang Hp -> Hutang Klaim Sopir (disesuaikan via UI)
INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT 'Piutang Hp', 'debet', a.id, 'potongan'
FROM public.accounts a WHERE a.code='210016'
ON CONFLICT DO NOTHING;

-- Sisa / Kembali uang saku -> Uang Muka Sangu (uang kembali ke kas)
INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT 'SISA', 'debet', a.id, 'realisasi_saku_sisa'
FROM public.accounts a WHERE a.code='113003'
ON CONFLICT DO NOTHING;
