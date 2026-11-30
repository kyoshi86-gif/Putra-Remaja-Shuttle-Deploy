-- ============================================================================
-- fase26 — Reklasifikasi jurnal dari akun PLACEHOLDER (nonaktif) ke COA ASLI
--           TIDAK mengubah nominal & pasangan D/K.
-- ----------------------------------------------------------------------------
-- Prasyarat: fase25 (mapping potongan + akun_sumber_id) sudah diterapkan.
-- Backup wajib: journals_bak_20261126, journal_details_bak_20261126,
--               kas_harian_bak_20261126.
--
-- Efek: Neraca, Laba Rugi, Trial Balance dan Buku Besar menampilkan SELURUH
--       pembukuan (bukan 13 jurnal uji), tanpa satu nominal pun berubah.
--
-- IDEMPOTEN: baris yang sudah memakai COA asli tidak disentuh lagi, sehingga
-- script aman dijalankan berulang (re-run setelah menambah pola/mapping).
-- ============================================================================
BEGIN;

-- ---------------------------------------------------------------------------
-- 0) Pola tambahan (fallback data lama yang belum punya kategori/sumber).
--    Hanya pola yang tidak ambigu. Sisanya jatuh ke "lain-lain" dan bisa
--    disempurnakan lewat menu Mapping Akun Kas Harian.
-- ---------------------------------------------------------------------------
INSERT INTO public.kas_harian_pola_akun (pola, account_id)
SELECT v.pola, a.id
FROM (VALUES
  ('pinjaman piutang sopir',        '114010'),
  ('beli filter oli',               '520006'),
  ('beli kampas rem',               '520006'),
  ('beli vanbelt',                  '520006'),
  ('beli bearing',                  '520006'),
  ('beli kaliper',                  '520006'),
  ('beli cylinder kit',             '520006'),
  ('beli sparepart',                '520006'),
  ('biaya ganti laker',             '520006'),
  ('beli solar',                    '520001'),
  ('biaya cuci',                    '520010'),
  ('biaya ganti hp',                '520012'),
  ('bayar tagihan hp',              '114010'),
  ('bayar perpanjangan stnk',       '520019'),
  ('bayar astek',                   '610003'),
  ('bayar wifi',                    '610030')
) AS v(pola, code)
JOIN public.accounts a ON a.code = v.code
WHERE NOT EXISTS (
  SELECT 1 FROM public.kas_harian_pola_akun p WHERE lower(p.pola) = lower(v.pola)
);

-- ---------------------------------------------------------------------------
-- 1) Tabel kerja: satu baris per kas_harian -> akun lawan + akun kas resolusi
--    Urutan resolusi SAMA PERSIS dengan trigger post_kas_harian_journal():
--    mapping sumber -> mapping tanpa sumber -> pola kata -> default.
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE tmp_reklas ON COMMIT DROP AS
SELECT
    k.id AS kas_id,
    k.jenis_transaksi,
    COALESCE(
        (SELECT m.account_id
           FROM public.kas_harian_akun_mapping m
          WHERE COALESCE(m.sumber_tabel, '') = COALESCE(k.sumber_tabel, '')
            AND m.kategori = k.kategori
            AND m.jenis_transaksi = k.jenis_transaksi
          LIMIT 1),
        (SELECT m.account_id
           FROM public.kas_harian_akun_mapping m
          WHERE m.sumber_tabel IS NULL
            AND m.kategori = k.kategori
            AND m.jenis_transaksi = k.jenis_transaksi
          LIMIT 1),
        (SELECT p.account_id
           FROM public.kas_harian_pola_akun p
          WHERE position(lower(p.pola) in lower(coalesce(k.keterangan, ''))) > 0
          ORDER BY char_length(p.pola) DESC
          LIMIT 1),
        (SELECT a.id FROM public.accounts a
          WHERE a.code = (CASE WHEN k.jenis_transaksi = 'debet' THEN '410013' ELSE '610034' END))
    ) AS lawan_id,
    COALESCE(
        k.akun_sumber_id,
        (SELECT s.value::uuid FROM public.app_settings s WHERE s.key = 'KAS_DEFAULT_ACCOUNT_ID'),
        (SELECT a.id FROM public.accounts a WHERE a.code = '111001')
    ) AS kas_acc
FROM public.kas_harian k;

-- Akun hasil resolusi WAJIB aktif & bisa diposting; kalau tidak, pakai "lain-lain"
UPDATE tmp_reklas t SET lawan_id = (SELECT a.id FROM public.accounts a WHERE a.code = '610034')
 WHERE NOT EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = t.lawan_id AND a.is_active AND a.is_posting);
UPDATE tmp_reklas t SET lawan_id = (SELECT a.id FROM public.accounts a WHERE a.code = '410013')
 WHERE NOT EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = t.lawan_id AND a.is_active AND a.is_posting);
UPDATE tmp_reklas t SET kas_acc = (SELECT a.id FROM public.accounts a WHERE a.code = '111001')
 WHERE NOT EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = t.kas_acc AND a.is_active AND a.is_posting);

-- Jaga-jaga: resolusi tidak boleh NULL (kalau NULL, baris tidak diubah)
DELETE FROM tmp_reklas WHERE lawan_id IS NULL OR kas_acc IS NULL;

-- ---------------------------------------------------------------------------
-- 2) Klasifikasi baris detail SEBELUM diubah (idempoten):
--    KAS   <- A-100 (Kas Kasir) / A-101 (Bank BCA IN)
--    LAWAN <- X-500 (Beban Operasional) / R-400 (Pendapatan) /
--             R-401 (Pendapatan Lain) / A-120 (Piutang Usaha)
--    Selain itu diabaikan (sudah COA asli).
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE tmp_reklas_rows ON COMMIT DROP AS
SELECT d.id AS detail_id, d.journal_id,
       CASE WHEN a.code IN ('A-100', 'A-101') THEN 'KAS'
            ELSE 'LAWAN' END AS sisi,
       t.kas_acc, t.lawan_id
  FROM public.journal_details d
  JOIN public.journals j ON j.id = d.journal_id
  JOIN public.accounts a ON a.id = d.account_id
  LEFT JOIN tmp_reklas t ON t.kas_id::text = j.source_id
 WHERE j.source_type = 'KAS_HARIAN'
   AND a.code IN ('A-100', 'A-101', 'X-500', 'R-400', 'R-401', 'A-120');

-- ---------------------------------------------------------------------------
-- 3) SISI KAS: A-100 -> akun kas resolusi (111001 atau akun_sumber_id baris)
-- ---------------------------------------------------------------------------
UPDATE public.journal_details d
   SET account_id = r.kas_acc
  FROM tmp_reklas_rows r
 WHERE d.id = r.detail_id
   AND r.sisi = 'KAS'
   AND r.kas_acc IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 4) SISI LAWAN: X-500 / R-400 / R-401 / A-120 -> akun hasil resolusi
-- ---------------------------------------------------------------------------
UPDATE public.journal_details d
   SET account_id = r.lawan_id
  FROM tmp_reklas_rows r
 WHERE d.id = r.detail_id
   AND r.sisi = 'LAWAN'
   AND r.lawan_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 5) Jurnal manual lama tanpa source_type (reference 'test'): A-100 -> 111001,
--    A-101 -> 112001 BCA 1266877979 IN PT PRB (bank masuk).
--    CATATAN: target table (d) TIDAK boleh dirujuk dari klausa JOIN di FROM,
--    jadi dipakai CTE + subquery.
-- ---------------------------------------------------------------------------
WITH target AS (
    SELECT d.id AS detail_id,
           CASE a.code WHEN 'A-100' THEN '111001'
                       WHEN 'A-101' THEN '112001' END AS new_code
      FROM public.journal_details d
      JOIN public.journals j ON j.id = d.journal_id
      JOIN public.accounts a ON a.id = d.account_id
     WHERE COALESCE(j.source_type, '') = ''
       AND a.code IN ('A-100', 'A-101')
)
UPDATE public.journal_details d
   SET account_id = (SELECT a2.id FROM public.accounts a2 WHERE a2.code = t.new_code)
  FROM target t
 WHERE d.id = t.detail_id;

-- ---------------------------------------------------------------------------
-- 6) Selaraskan jurnal yang SUDAH memakai COA asli tetapi akunnya masih hasil
--    mapping LAMA (Piutang Driver / Klaim Laka -> 210016 Hutang Klaim Sopir).
--    Hanya kategori yang mapping-nya berubah di fase25; nominal tidak berubah
--    sehingga keseimbangan jurnal tetap.
-- ---------------------------------------------------------------------------
WITH upd AS (
    SELECT d.id AS detail_id, m.account_id AS new_acc
      FROM public.journals j
      JOIN public.kas_harian k ON k.id::text = j.source_id
      JOIN public.journal_details d ON d.journal_id = j.id
      JOIN public.accounts a ON a.id = d.account_id
      JOIN public.kas_harian_akun_mapping m
        ON COALESCE(m.sumber_tabel, '') = COALESCE(k.sumber_tabel, '')
       AND m.kategori = k.kategori
       AND m.jenis_transaksi = k.jenis_transaksi
     WHERE j.source_type = 'KAS_HARIAN'
       AND k.kategori IN ('Piutang Driver', 'Klaim Laka')
       AND a.code IN ('210016', '210014')
       AND m.account_id <> d.account_id
)
UPDATE public.journal_details d
   SET account_id = u.new_acc
  FROM upd u
 WHERE d.id = u.detail_id;

COMMIT;

-- ============================================================================
-- VERIFIKASI (jalankan manual setelah COMMIT)
-- ----------------------------------------------------------------------------
-- A. Total debit HARUS tetap = total kredit = 4.747.871.001,25
--    SELECT round(sum(debit),2) debet, round(sum(credit),2) kredit FROM journal_details;
--
-- B. Tidak ada lagi baris yang memakai akun nonaktif (harus 0 baris)
--    SELECT a.code, a.is_active, count(*)
--      FROM journal_details d JOIN accounts a ON a.id=d.account_id
--     WHERE a.is_active = false GROUP BY 1,2;
--
-- C. Setiap jurnal tetap seimbang (harus 0 baris)
--    SELECT j.id, round(sum(d.debit)-sum(d.credit),2) selisih
--      FROM journals j JOIN journal_details d ON d.journal_id=j.id
--     GROUP BY j.id HAVING abs(sum(d.debit)-sum(d.credit)) > 0.01;
-- ============================================================================
