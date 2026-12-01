-- ============================================================
-- FASE 35 — KETERANGAN BARIS AKUN KAS DI JURNAL MENGIKUTI
--           TRANSAKSI (bukan generik "Kas masuk"/"Kas keluar")
-- ------------------------------------------------------------
-- Aturan:
--   * Jika transaksi punya 1 baris  -> keterangan = keterangan baris itu.
--   * Jika 2+ baris                -> digabung dengan "; " (sama seperti
--                                      tampilan Kas Harian), contoh:
--                                      "penjualan tiket a.n; pendapatan paket"
--   * Jika semua baris kosong       -> fallback "Kas masuk"/"Kas keluar".
-- ============================================================

CREATE OR REPLACE FUNCTION public.post_kas_harian_manual_journal(p_kas_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    h record; d record;
    v_acc_kas uuid; v_journal uuid;
    v_total numeric := 0; v_cnt int := 0;
    v_user_name text;
    v_kas_desc text;
BEGIN
    SELECT * INTO h FROM public.kas_harian WHERE id = p_kas_id;
    IF h.id IS NULL THEN
        RAISE EXCEPTION 'Transaksi kas tidak ditemukan.';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.journals j
        WHERE j.source_type = 'KAS_HARIAN' AND j.source_id = p_kas_id::text
    ) THEN
        RETURN 0;
    END IF;

    v_acc_kas := public._kas_acc_default(h.entity_id);
    IF v_acc_kas IS NULL THEN
        RAISE EXCEPTION 'Akun Kas default tidak ditemukan (set di Mapping Akun Kas Harian).';
    END IF;

    SELECT COALESCE(SUM(nominal), 0) INTO v_total
    FROM public.kas_harian_detail WHERE kas_harian_id = p_kas_id;
    IF v_total <= 0 THEN
        RAISE EXCEPTION 'Minimal satu baris nominal wajib diisi.';
    END IF;

    -- Keterangan gabungan baris transaksi (untuk baris akun kas di jurnal)
    SELECT COALESCE(
        string_agg(NULLIF(trim(dd.keterangan), ''), '; ' ORDER BY dd.created_at),
        ''
    ) INTO v_kas_desc
    FROM public.kas_harian_detail dd
    WHERE dd.kas_harian_id = p_kas_id;

    v_user_name := NULL;
    IF h.user_id IS NOT NULL AND h.user_id <> '' THEN
        SELECT name INTO v_user_name FROM public.custom_users WHERE id = h.user_id;
    END IF;

    v_journal := gen_random_uuid();
    INSERT INTO public.journals
        (id, tanggal, description, reference, created_at, entity_id,
         source_type, source_id, posting_key, posted_at, posted_by, user_id)
    VALUES
        (v_journal, h.tanggal,
         COALESCE(NULLIF(h.keterangan, ''), NULLIF(v_kas_desc, ''), 'Kas ' || h.jenis_transaksi),
         h.bukti_transaksi, now(), h.entity_id,
         'KAS_HARIAN', p_kas_id::text, 'KAS:' || p_kas_id::text, now(),
         COALESCE(v_user_name, h.user_id), h.user_id);

    IF h.jenis_transaksi = 'debet' THEN
        FOR d IN SELECT * FROM public.kas_harian_detail
                 WHERE kas_harian_id = p_kas_id ORDER BY created_at LOOP
            INSERT INTO public.journal_details
                (journal_id, account_id, debit, credit, description)
            VALUES (v_journal, d.account_id, 0, d.nominal, COALESCE(d.keterangan, ''));
            v_cnt := v_cnt + 1;
        END LOOP;
        INSERT INTO public.journal_details
            (journal_id, account_id, debit, credit, description)
        VALUES (v_journal, v_acc_kas, v_total, 0,
                COALESCE(NULLIF(v_kas_desc, ''), 'Kas masuk'));
    ELSE
        FOR d IN SELECT * FROM public.kas_harian_detail
                 WHERE kas_harian_id = p_kas_id ORDER BY created_at LOOP
            INSERT INTO public.journal_details
                (journal_id, account_id, debit, credit, description)
            VALUES (v_journal, d.account_id, d.nominal, 0, COALESCE(d.keterangan, ''));
            v_cnt := v_cnt + 1;
        END LOOP;
        INSERT INTO public.journal_details
            (journal_id, account_id, debit, credit, description)
        VALUES (v_journal, v_acc_kas, 0, v_total,
                COALESCE(NULLIF(v_kas_desc, ''), 'Kas keluar'));
    END IF;

    RETURN v_cnt + 1;
END $function$;

GRANT EXECUTE ON FUNCTION public.post_kas_harian_manual_journal(uuid) TO authenticated, service_role;
