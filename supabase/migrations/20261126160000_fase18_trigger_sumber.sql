-- ============================================================
-- FASE 18 — TRIGGER PAKAI MAPPING SUMBER (sumber_tabel + kategori)
-- ------------------------------------------------------------
-- Urutan resolusi akun lawan:
--   1) Mapping sumber: (sumber_tabel, kategori) — sumber sejati
--   2) Mapping kategori lama (sumber_tabel NULL tapi kategori cocok)
--   3) Pola kata (fallback untuk data lama)
--   4) Default (410001/610001)
-- ============================================================

CREATE OR REPLACE FUNCTION public.post_kas_harian_journal(p_kas_id uuid DEFAULT NULL)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER AS $$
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

        -- 4) default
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
END
$$;

-- pastikan trigger tetap jalan
DROP TRIGGER IF EXISTS trg_kas_harian_post_journal ON public.kas_harian;
CREATE TRIGGER trg_kas_harian_post_journal
    AFTER INSERT ON public.kas_harian
    FOR EACH ROW EXECUTE FUNCTION public.tg_kas_harian_post_journal();
