-- ============================================================================
-- fase25 — Perbaikan mapping akun potongan + dukungan beban NON-TUNAI (E-toll)
-- ----------------------------------------------------------------------------
-- Non-destruktif: hanya UPDATE/INSERT tabel mapping + 1 kolom baru + rewrite
-- fungsi trigger. TIDAK mengubah nominal atau baris jurnal historis.
-- ============================================================================
BEGIN;

-- ---------------------------------------------------------------------------
-- 1) Piutang Driver: Hutang Klaim Sopir (210016) -> Piutang Karyawan (114010)
--    debet (potongan premi = pelunasan kasbon) maupun kredit (kasbon diberikan)
-- ---------------------------------------------------------------------------
UPDATE public.kas_harian_akun_mapping m
SET account_id = a.id
FROM public.accounts a
WHERE a.code = '114010'
  AND m.kategori = 'Piutang Driver'
  AND m.jenis_transaksi IN ('debet', 'kredit');

-- ---------------------------------------------------------------------------
-- 2) Klaim Laka -> Biaya Perbaikan Armada (520007) sebagai contra-expense.
--    Potongan untuk klaim kerusakan mengurangi beban perbaikan yang sudah
--    diakui — bukan menambah hutang yang tak pernah selesai.
-- ---------------------------------------------------------------------------
UPDATE public.kas_harian_akun_mapping m
SET account_id = a.id
FROM public.accounts a
WHERE a.code = '520007'
  AND m.kategori = 'Klaim Laka';

-- ---------------------------------------------------------------------------
-- 3) Jaminan Driver tanpa sumber (data lama) sisi debet -> 210014
--    (sopir menyetor jaminan: Dr Kas / Cr Hutang Jaminan Sopir)
-- ---------------------------------------------------------------------------
INSERT INTO public.kas_harian_akun_mapping
  (sumber_tabel, kategori, jenis_transaksi, account_id, is_standard)
SELECT NULL, 'Jaminan Driver', 'debet', a.id, true
FROM public.accounts a WHERE a.code = '210014'
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- 4) Kolom akun sumber per baris: agar satu baris kas bisa memakai rekening
--    sendiri (mis. E-toll fleet card) alih-alih selalu Kas Shuttle.
-- ---------------------------------------------------------------------------
ALTER TABLE public.kas_harian
  ADD COLUMN IF NOT EXISTS akun_sumber_id uuid REFERENCES public.accounts(id);

COMMENT ON COLUMN public.kas_harian.akun_sumber_id IS
  'Akun kas/bank sumber baris ini. NULL = pakai app_settings.KAS_DEFAULT_ACCOUNT_ID. Dipakai untuk beban non-tunai (E-toll fleet).';

-- ---------------------------------------------------------------------------
-- 5) Mapping beban E-toll dari premi driver (non-tunai, kartu fleet)
--    sumber_tabel='premi_driver', kategori='ETOLL', kredit -> 520004
-- ---------------------------------------------------------------------------
INSERT INTO public.kas_harian_akun_mapping
  (sumber_tabel, kategori, jenis_transaksi, account_id, is_standard)
SELECT 'premi_driver', 'ETOLL', 'kredit', a.id, true
FROM public.accounts a WHERE a.code = '520004'
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- 6) Pola akun untuk data lama (fallback bila mapping tidak ada).
--    Ditambahkan hanya untuk kelompok yang tidak ambigu; sisanya jatuh ke
--    akun "lain-lain" (lihat butir 7) dan bisa disempurnakan lewat menu
--    Mapping Akun Kas Harian.
-- ---------------------------------------------------------------------------
INSERT INTO public.kas_harian_pola_akun (pola, account_id)
SELECT v.pola, a.id
FROM (VALUES
  ('tarik tunai bca',              '112001'),
  ('penjualan tiket outlet jombor','410002'),
  ('penjualan tiket outlet smg',   '410003'),
  ('penjualan tiket outlet semarang','410003'),
  ('penjualan paket outlet jombor','410010'),
  ('penjualan paket outlet smg',   '410011'),
  ('potongan piutang driver',      '114010'),
  ('bayar tagihan hp driver',      '114010'),
  ('sisa kasbon',                  '114010'),
  ('kasbon',                       '114010'),
  ('perpanjangan stnk',            '520019'),
  ('ambil jaminan sopir',          '210014'),
  ('setor omset smg',              '112003'),
  ('token listrik outlet smg',     '610030'),
  ('wifi telkomsel outlet semarang','610030'),
  ('saldo awal',                   '310001')
) AS v(pola, code)
JOIN public.accounts a ON a.code = v.code
WHERE NOT EXISTS (
  SELECT 1 FROM public.kas_harian_pola_akun p WHERE lower(p.pola) = lower(v.pola)
);

-- ---------------------------------------------------------------------------
-- 7) Default fallback trigger: "lain-lain", BUKAN Pendapatan Pool / Gaji.
--    Default lama (410001 / 610001) membuat kas keluar tak dikenal jatuh ke
--    Biaya Gaji Karyawan — menyesatkan laporan.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.post_kas_harian_journal(p_kas_id uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    k record;
    v_acc_kas_default uuid;
    v_acc_kas uuid;
    v_acc_lawan uuid;
    v_journal uuid;
    v_user_name text;
    v_ket text;
    v_cnt int := 0;
BEGIN
    v_acc_kas_default := NULL;
    SELECT value::uuid INTO v_acc_kas_default
    FROM public.app_settings WHERE key = 'KAS_DEFAULT_ACCOUNT_ID';
    IF v_acc_kas_default IS NULL THEN
        SELECT id INTO v_acc_kas_default FROM public.accounts WHERE code = '111001';
    END IF;

    FOR k IN
        SELECT k2.*
        FROM public.kas_harian k2
        WHERE (p_kas_id IS NULL OR k2.id = p_kas_id)
          AND COALESCE(k2.nominal, 0) > 0
          AND NOT EXISTS (
              SELECT 1 FROM public.journals j
              WHERE j.source_type = 'KAS_HARIAN' AND j.source_id = k2.id::text
          )
    LOOP
        -- akun kas: baris boleh menentukan sendiri (mis. FLEET FLAZZ utk e-toll)
        v_acc_kas := COALESCE(k.akun_sumber_id, v_acc_kas_default);
        IF v_acc_kas IS NULL THEN
            RAISE EXCEPTION 'Akun Kas default tidak ditemukan (set di Mapping Akun Kas Harian)';
        END IF;

        -- 1) mapping sumber: (sumber_tabel, kategori)
        v_acc_lawan := NULL;
        SELECT account_id INTO v_acc_lawan
        FROM public.kas_harian_akun_mapping
        WHERE COALESCE(sumber_tabel, '') = COALESCE(k.sumber_tabel, '')
          AND kategori = k.kategori
          AND jenis_transaksi = k.jenis_transaksi
        LIMIT 1;

        -- 2) mapping kategori lama (sumber_tabel NULL)
        IF v_acc_lawan IS NULL THEN
            SELECT account_id INTO v_acc_lawan
            FROM public.kas_harian_akun_mapping
            WHERE sumber_tabel IS NULL AND kategori = k.kategori AND jenis_transaksi = k.jenis_transaksi
            LIMIT 1;
        END IF;

        -- 3) pola kata (fallback data lama)
        IF v_acc_lawan IS NULL THEN
            SELECT p.account_id INTO v_acc_lawan
            FROM public.kas_harian_pola_akun p
            WHERE position(lower(p.pola) in lower(coalesce(k.keterangan, ''))) > 0
            ORDER BY char_length(p.pola) DESC
            LIMIT 1;
        END IF;

        -- 4) default: pendapatan lain-lain / biaya lain-lain
        IF v_acc_lawan IS NULL THEN
            SELECT id INTO v_acc_lawan FROM public.accounts
            WHERE code = (CASE WHEN k.jenis_transaksi = 'debet' THEN '410013' ELSE '610034' END);
        END IF;

        v_user_name := NULL;
        IF k.user_id IS NOT NULL AND k.user_id <> '' THEN
            SELECT name INTO v_user_name FROM public.custom_users WHERE id = k.user_id;
        END IF;

        v_ket := NULL;
        IF k.keterangan IS NOT NULL AND k.keterangan <> '' THEN
            v_ket := k.keterangan;
        ELSE
            v_ket := k.kategori;
        END IF;

        v_journal := gen_random_uuid();
        INSERT INTO public.journals
            (id, tanggal, description, reference, created_at, entity_id,
             source_type, source_id, posting_key, posted_at, posted_by, user_id)
        VALUES
            (v_journal, k.tanggal, v_ket, k.bukti_transaksi,
             now(), k.entity_id,
             'KAS_HARIAN', k.id::text, 'KAS:' || k.id::text, now(),
             COALESCE(v_user_name, k.user_id), k.user_id);

        -- kedua baris memakai keterangan yang SAMA
        IF k.jenis_transaksi = 'debet' THEN
            INSERT INTO public.journal_details (journal_id, account_id, debit, credit, description) VALUES
                (v_journal, v_acc_kas, k.nominal, 0, v_ket),
                (v_journal, v_acc_lawan, 0, k.nominal, v_ket);
        ELSE
            INSERT INTO public.journal_details (journal_id, account_id, debit, credit, description) VALUES
                (v_journal, v_acc_lawan, k.nominal, 0, v_ket),
                (v_journal, v_acc_kas, 0, k.nominal, v_ket);
        END IF;
        v_cnt := v_cnt + 1;
    END LOOP;
    RETURN v_cnt;
END
$function$;

COMMIT;
