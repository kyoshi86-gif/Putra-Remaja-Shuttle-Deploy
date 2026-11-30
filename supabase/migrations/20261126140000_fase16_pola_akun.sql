-- ============================================================
-- FASE 16 — MAPPING POLA KATA -> AKUN + KETERANGAN KAS SAMA
-- ------------------------------------------------------------
-- 1) Tabel baru kas_harian_pola_akun (pola kata -> akun COA)
-- 2) Seed pola sesuai kebutuhan (uang saku, biaya, potongan)
-- 3) Trigger memakai pola terpanjang yang cocok dgn keterangan;
--    fallback ke tabel kategori lama, lalu default.
-- 4) Kedua baris journal_details (Kas & lawan) kini memakai
--    keterangan yang sama.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.kas_harian_pola_akun (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    pola       text NOT NULL UNIQUE,
    account_id uuid NOT NULL REFERENCES public.accounts(id),
    created_at timestamptz DEFAULT now()
);

-- ---------- seed pola default (sesuai contoh) ----------
INSERT INTO public.kas_harian_pola_akun (pola, account_id)
SELECT v.pola, a.id
FROM (VALUES
    ('Uang Saku',            '113003'),
    ('Realisasi Saku',       '113003'),
    ('Biaya BBM',            '520001'),
    ('Biaya Makan',          '520002'),
    ('Biaya Parkir',         '520003'),
    ('Biaya E-toll',         '520004'),
    ('Biaya Snack',          '520005'),
    ('Biaya Sparepart',      '520006'),
    ('Biaya Perbaikan',      '520007'),
    ('Biaya Ban',            '520008'),
    ('Premi Driver',         '520009'),
    ('Bonus Driver',         '520009'),
    ('Potongan Jaminan',     '210014'),
    ('Potongan Piutang',     '210099'),
    ('Potongan Klaim',       '210016'),
    ('Potongan Bayar',       '210099')
) v(pola, code)
JOIN public.accounts a ON a.code = v.code
WHERE NOT EXISTS (SELECT 1 FROM public.kas_harian_pola_akun p WHERE p.pola = v.pola);

-- ---------- trigger: fungsi baru ----------
CREATE OR REPLACE FUNCTION public.post_kas_harian_journal(p_kas_id uuid DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
    k record;
    v_acc_kas uuid;
    v_acc_lawan uuid;
    v_journal uuid;
    v_user_name text;
    v_ket text;
    v_cnt int := 0;
BEGIN
    v_acc_kas := NULL;
    SELECT value::uuid INTO v_acc_kas
    FROM public.app_settings WHERE key = 'KAS_DEFAULT_ACCOUNT_ID';
    IF v_acc_kas IS NULL THEN
        SELECT id INTO v_acc_kas FROM public.accounts WHERE code = '111001';
    END IF;
    IF v_acc_kas IS NULL THEN
        RAISE EXCEPTION 'Akun Kas default tidak ditemukan (set di Mapping Akun Kas Harian)';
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
        -- cari akun lawan via POLA KATA terpanjang yang cocok dgn keterangan
        v_acc_lawan := NULL;
        SELECT p.account_id INTO v_acc_lawan
        FROM public.kas_harian_pola_akun p
        WHERE position(lower(p.pola) in lower(coalesce(k.keterangan, ''))) > 0
        ORDER BY char_length(p.pola) DESC
        LIMIT 1;

        -- fallback: tabel kategori lama
        IF v_acc_lawan IS NULL THEN
            SELECT account_id INTO v_acc_lawan FROM public.kas_harian_akun_mapping
            WHERE kategori = k.kategori AND jenis_transaksi = k.jenis_transaksi;
        END IF;

        -- fallback default
        IF v_acc_lawan IS NULL THEN
            SELECT id INTO v_acc_lawan FROM public.accounts
            WHERE code = (CASE WHEN k.jenis_transaksi = 'debet' THEN '410001' ELSE '610001' END);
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
END $$;

-- ---------- backfill: SEMUA baris detail pakai keterangan jurnal ----------
UPDATE public.journal_details d
SET description = j.description
FROM public.journals j
WHERE d.journal_id = j.id
  AND j.source_type = 'KAS_HARIAN';
