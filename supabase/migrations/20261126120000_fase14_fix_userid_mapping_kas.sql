-- ============================================================
-- FASE 14 — FIX USER ID DI JURNAL + KONFIGURASI AKUN KAS HARIAN
-- ------------------------------------------------------------
-- 1) Buat tabel app_settings utk menyimpan akun Kas default.
-- 2) Perbaiki post_kas_harian_journal:
--      a. resolve user dari custom_users (kode pendek -> nama)
--      b. akun Kas dibaca dari app_settings (default 111001),
--         bukan hardcoded A-100
--      c. simpan user_id (kode) + posted_by (nama)
-- 3) Backfill jurnal kas yang sudah ada dengan nama user.
-- ============================================================

-- ---------- 1) tabel pengaturan ----------
CREATE TABLE IF NOT EXISTS public.app_settings (
    key text PRIMARY KEY,
    value text,
    entity_id uuid REFERENCES public.entities(id) ON DELETE CASCADE,
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- seed akun kas default (Kas Shuttle)
INSERT INTO public.app_settings (key, value, entity_id)
VALUES ('KAS_DEFAULT_ACCOUNT_ID', (SELECT id::text FROM public.accounts WHERE code = '111001'), NULL)
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

-- ---------- 2) ganti fungsi posting ----------
CREATE OR REPLACE FUNCTION public.post_kas_harian_journal(p_kas_id uuid DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
    k record;
    v_acc_kas uuid;
    v_acc_lawan uuid;
    v_journal uuid;
    v_user_name text;
    v_cnt int := 0;
BEGIN
    -- baca akun kas dari pengaturan, fallback ke 111001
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
        v_acc_lawan := NULL;
        SELECT account_id INTO v_acc_lawan FROM public.kas_harian_akun_mapping
        WHERE kategori = k.kategori AND jenis_transaksi = k.jenis_transaksi;
        IF v_acc_lawan IS NULL THEN
            SELECT id INTO v_acc_lawan FROM public.accounts
            WHERE code = CASE WHEN k.jenis_transaksi = 'debet' THEN '410001' ELSE '610001' END;
        END IF;

        -- resolve user dari custom_users (kode pendek -> nama)
        v_user_name := NULL;
        IF k.user_id IS NOT NULL AND k.user_id <> '' THEN
            SELECT name INTO v_user_name FROM public.custom_users WHERE id = k.user_id;
        END IF;

        v_journal := gen_random_uuid();
        INSERT INTO public.journals
            (id, tanggal, description, reference, created_at, entity_id,
             source_type, source_id, posting_key, posted_at, posted_by, user_id)
        VALUES
            (v_journal, k.tanggal, COALESCE(k.keterangan, k.kategori), k.bukti_transaksi,
             now(), k.entity_id,
             'KAS_HARIAN', k.id::text, 'KAS:' || k.id::text, now(),
             COALESCE(v_user_name, k.user_id), k.user_id);

        IF k.jenis_transaksi = 'debet' THEN
            INSERT INTO public.journal_details (journal_id, account_id, debit, credit, description) VALUES
                (v_journal, v_acc_kas, k.nominal, 0, 'Kas'),
                (v_journal, v_acc_lawan, 0, k.nominal, COALESCE(k.kategori, ''));
        ELSE
            INSERT INTO public.journal_details (journal_id, account_id, debit, credit, description) VALUES
                (v_journal, v_acc_lawan, k.nominal, 0, COALESCE(k.kategori, '')),
                (v_journal, v_acc_kas, 0, k.nominal, 'Kas');
        END IF;
        v_cnt := v_cnt + 1;
    END LOOP;
    RETURN v_cnt;
END $$;

-- ---------- 3) backfill user id & nama pada jurnal kas yang ada ----------
UPDATE public.journals j
SET posted_by = COALESCE(cu.name, kh.user_id),
    user_id  = kh.user_id
FROM public.kas_harian kh
LEFT JOIN public.custom_users cu ON cu.id = kh.user_id
WHERE j.source_type = 'KAS_HARIAN'
  AND j.source_id = kh.id::text
  AND j.posted_by IS NULL
  AND kh.user_id IS NOT NULL AND kh.user_id <> '';
