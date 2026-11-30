-- ============================================================================
-- fase27 — Biaya E-toll NON-TUNAI (kartu FLEET FLAZZ)
-- ----------------------------------------------------------------------------
-- Masalah: biaya_etoll di premi_driver tidak pernah masuk kas_harian sehingga
--          tidak pernah terjurnal (3.290 premi / Rp186,3 juta hilang dari buku).
-- Solusi : jurnal TERPISAH dari kas_harian, dipicu trigger premi_driver:
--          Dr 520004 Biaya E-toll Armada
--          Cr 112009 FLEET FLAZZ   (kartu, bukan kas kasir)
-- Kenapa tidak lewat kas_harian? karena saldo kas_harian dihitung dari kolom
--          nominal di tabel itu; e-toll non-tunai tidak boleh menggeser saldo kas.
--
-- BACKFILL historis TIDAK dijalankan di sini (butuh persetujuan user).
--   Untuk backfill: SELECT public.post_etoll_journal(id) FROM premi_driver
--                   WHERE COALESCE(biaya_etoll,0) > 0;
-- ============================================================================
BEGIN;

CREATE OR REPLACE FUNCTION public.post_etoll_journal(p_premi_id integer)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    r            record;
    v_expense    uuid;
    v_card       uuid;
    v_id         uuid;
BEGIN
    SELECT * INTO r FROM public.premi_driver WHERE id = p_premi_id;

    -- hapus jurnal e-toll lama (idempoten / saat biaya diubah jadi 0)
    DELETE FROM public.journals
     WHERE posting_key = 'ETOLL:' || p_premi_id::text;

    IF r IS NULL OR COALESCE(r.biaya_etoll, 0) <= 0 THEN
        RETURN NULL;
    END IF;

    SELECT id INTO v_expense FROM public.accounts WHERE code = '520004';
    SELECT id INTO v_card    FROM public.accounts WHERE code = '112009';
    IF v_expense IS NULL OR v_card IS NULL THEN
        RETURN NULL;
    END IF;

    INSERT INTO public.journals
        (id, tanggal, description, reference, created_at, entity_id,
         source_type, source_id, posting_key, posted_at, posted_by, user_id)
    VALUES
        (gen_random_uuid(), r.tanggal,
         'Biaya E-toll ' || COALESCE(r.driver, '') || ' ' || COALESCE(r.no_polisi, ''),
         r.no_premi_driver, now(), r.entity_id,
         'PREMI_DRIVER', p_premi_id::text, 'ETOLL:' || p_premi_id::text,
         now(), 'system', r.user_id)
    RETURNING id INTO v_id;

    INSERT INTO public.journal_details (journal_id, account_id, debit, credit, description)
    VALUES
        (v_id, v_expense, r.biaya_etoll, 0,
         'Biaya E-toll ' || r.no_premi_driver),
        (v_id, v_card, 0, r.biaya_etoll,
         'FLEET FLAZZ ' || COALESCE(NULLIF(r.kartu_etoll, ''), '-'));

    RETURN v_id;
END $function$;

CREATE OR REPLACE FUNCTION public.tg_premi_driver_etoll()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
    PERFORM public.post_etoll_journal(NEW.id);
    RETURN NEW;
END $function$;

DROP TRIGGER IF EXISTS trg_premi_driver_etoll ON public.premi_driver;
CREATE TRIGGER trg_premi_driver_etoll
    AFTER INSERT OR UPDATE OF biaya_etoll, kartu_etoll, tanggal, driver, no_polisi
    ON public.premi_driver
    FOR EACH ROW EXECUTE FUNCTION public.tg_premi_driver_etoll();

COMMIT;
