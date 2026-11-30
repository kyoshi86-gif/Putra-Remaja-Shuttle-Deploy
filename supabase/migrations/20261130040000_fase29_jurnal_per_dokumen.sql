-- ============================================================
-- FASE 29 — JURNAL KAS HARIAN: 1 JURNAL PER DOKUMEN + KAS NETO
-- ------------------------------------------------------------
-- Konsep (sesuai contoh user):
--   * Satu No Bukti + tanggal + entity  ->  SATU jurnal.
--   * Akun kas hanya muncul SEKALI dengan nilai NETO,
--     jadi tidak ada "kas masuk fiktif" yang langsung keluar lagi.
--   * Akun biaya / hutang / uang muka tetap BRUTO sesuai arahnya.
--   * Trigger INSERT / UPDATE / DELETE membangun ULANG jurnal
--     dokumen, sehingga selalu konsisten (tidak dobel, tidak yatim).
--
-- Berlaku untuk transaksi BARU dan transaksi yang diedit.
-- Jurnal historis TIDAK diubah oleh migration ini (tanpa backfill).
-- Idempoten: aman dijalankan berulang.
-- ============================================================

BEGIN;

-- ---------- 1. Fungsi inti: bangun ulang jurnal 1 dokumen ----------
CREATE OR REPLACE FUNCTION public._rebuild_kas_doc_journal(
    p_bukti   text,
    p_tanggal date,
    p_entity  uuid
) RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
    v_key         text;
    v_acc_default uuid;
    v_head        record;
    v_journal     uuid;
    v_dr          numeric := 0;
    v_cr          numeric := 0;
    v_n           int := 0;
BEGIN
    v_key := 'KASDOC:' || COALESCE(p_bukti, '')
             || ':' || p_tanggal::text
             || ':' || COALESCE(p_entity::text, '-');

    v_acc_default := NULL;
    SELECT value::uuid INTO v_acc_default
      FROM public.app_settings WHERE key = 'KAS_DEFAULT_ACCOUNT_ID';
    IF v_acc_default IS NULL THEN
        SELECT id INTO v_acc_default FROM public.accounts WHERE code = '111001';
    END IF;

    -- Satu baris sebagai header (tanggal / entity / user)
    SELECT * INTO v_head
      FROM public.kas_harian
     WHERE bukti_transaksi IS NOT DISTINCT FROM p_bukti
       AND tanggal = p_tanggal
       AND entity_id IS NOT DISTINCT FROM p_entity
     ORDER BY urutan NULLS LAST, created_at
     LIMIT 1;

    -- Hapus jurnal lama dokumen ini:
    --   a) jurnal dokumen (posting_key KASDOC:...)
    --   b) jurnal per-baris gaya lama (source_id = id baris kas dokumen ini)
    --      Baris skip_journal dikecualikan supaya jurnal manual (kas tanpa
    --      sumber / buku biaya) tidak ikut terhapus.
    DELETE FROM public.journals j
     WHERE j.source_type = 'KAS_HARIAN'
       AND ( j.posting_key = v_key
             OR j.source_id IN (
                    SELECT kh.id::text
                      FROM public.kas_harian kh
                     WHERE kh.bukti_transaksi IS NOT DISTINCT FROM p_bukti
                       AND kh.tanggal = p_tanggal
                       AND kh.entity_id IS NOT DISTINCT FROM p_entity
                       AND NOT COALESCE(kh.skip_journal, false) ) );

    IF v_head.id IS NULL THEN
        RETURN 0;   -- dokumen tak punya baris lagi -> jurnal dihapus
    END IF;

    INSERT INTO public.journals
        (id, tanggal, description, reference, created_at, entity_id,
         source_type, source_id, posting_key, posted_at, posted_by, user_id)
    VALUES
        (gen_random_uuid(), p_tanggal,
         LEFT(COALESCE(NULLIF(v_head.keterangan, ''),
                       NULLIF(v_head.kategori, ''),
                       'Kas Harian ' || COALESCE(p_bukti, '')), 500),
         p_bukti, now(), p_entity,
         'KAS_HARIAN', NULL, v_key, now(),
         COALESCE((SELECT cu.name FROM public.custom_users cu
                    WHERE cu.id = v_head.user_id), v_head.user_id),
         v_head.user_id)
    RETURNING id INTO v_journal;

    WITH k AS (
        SELECT kh.id, kh.jenis_transaksi, kh.nominal, kh.keterangan,
               kh.kategori, kh.sumber_tabel,
               COALESCE(kh.akun_sumber_id, v_acc_default) AS kas_acc
          FROM public.kas_harian kh
         WHERE kh.bukti_transaksi IS NOT DISTINCT FROM p_bukti
           AND kh.tanggal = p_tanggal
           AND kh.entity_id IS NOT DISTINCT FROM p_entity
           AND COALESCE(kh.nominal, 0) > 0
           AND NOT COALESCE(kh.skip_journal, false)
    ),
    res AS (
        SELECT k.*,
               COALESCE(
                   (SELECT m.account_id FROM public.kas_harian_akun_mapping m
                     WHERE COALESCE(m.sumber_tabel,'') = COALESCE(k.sumber_tabel,'')
                       AND m.kategori = k.kategori
                       AND m.jenis_transaksi = k.jenis_transaksi
                     LIMIT 1),
                   (SELECT m.account_id FROM public.kas_harian_akun_mapping m
                     WHERE m.sumber_tabel IS NULL
                       AND m.kategori = k.kategori
                       AND m.jenis_transaksi = k.jenis_transaksi
                     LIMIT 1),
                   (SELECT p.account_id FROM public.kas_harian_pola_akun p
                     WHERE position(lower(p.pola) in lower(COALESCE(k.keterangan,''))) > 0
                     ORDER BY char_length(p.pola) DESC
                     LIMIT 1),
                   (SELECT a.id FROM public.accounts a
                     WHERE a.code = CASE WHEN k.jenis_transaksi = 'debet'
                                         THEN '410013' ELSE '610034' END)
               ) AS lawan_acc
          FROM k
    ),
    kas_set AS (SELECT DISTINCT kas_acc FROM res),
    lines AS (
        SELECT res.kas_acc AS account_id,
               CASE WHEN res.jenis_transaksi = 'debet' THEN res.nominal ELSE 0 END AS dr,
               CASE WHEN res.jenis_transaksi = 'debet' THEN 0 ELSE res.nominal END AS cr,
               res.keterangan
          FROM res
        UNION ALL
        SELECT res.lawan_acc,
               CASE WHEN res.jenis_transaksi = 'debet' THEN 0 ELSE res.nominal END,
               CASE WHEN res.jenis_transaksi = 'debet' THEN res.nominal ELSE 0 END,
               res.keterangan
          FROM res
    ),
    agg AS (
        SELECT account_id,
               SUM(dr) AS dr,
               SUM(cr) AS cr,
               string_agg(DISTINCT NULLIF(keterangan, ''), '; ') AS ket
          FROM lines
         GROUP BY account_id
    ),
    fin AS (
        -- 1) AKUN KAS: hanya SEKALI, nilai NETO
        --    (kas masuk yang langsung keluar lagi tidak ditampilkan -> tidak fiktif)
        SELECT a.account_id,
               GREATEST(a.dr - a.cr, 0) AS dr,
               GREATEST(a.cr - a.dr, 0) AS cr,
               'Kas neto ' || COALESCE(p_bukti, '') AS ket
          FROM agg a
         WHERE a.account_id IN (SELECT kas_acc FROM kas_set)
        UNION ALL
        -- 2) AKUN LAIN: tetap BRUTO, dan dipecah per sisi karena constraint
        --    journal_details melarang debit & kredit terisi bersamaan
        --    (mis. BBM 204.000 keluar vs Klaim BBM 8.000 potongan)
        SELECT a.account_id, a.dr, 0::numeric, LEFT(COALESCE(a.ket, ''), 500)
          FROM agg a
         WHERE a.account_id NOT IN (SELECT kas_acc FROM kas_set)
           AND a.dr > 0
        UNION ALL
        SELECT a.account_id, 0::numeric, a.cr, LEFT(COALESCE(a.ket, ''), 500)
          FROM agg a
         WHERE a.account_id NOT IN (SELECT kas_acc FROM kas_set)
           AND a.cr > 0
    )
    INSERT INTO public.journal_details (journal_id, account_id, debit, credit, description)
    SELECT v_journal, f.account_id, f.dr, f.cr, COALESCE(f.ket, '')
      FROM fin f
     WHERE f.dr > 0 OR f.cr > 0;

    GET DIAGNOSTICS v_n = ROW_COUNT;

    IF v_n = 0 THEN
        DELETE FROM public.journals WHERE id = v_journal;
        RETURN 0;
    END IF;

    SELECT COALESCE(SUM(debit), 0), COALESCE(SUM(credit), 0)
      INTO v_dr, v_cr
      FROM public.journal_details WHERE journal_id = v_journal;

    IF abs(v_dr - v_cr) > 0.01 THEN
        RAISE EXCEPTION 'Jurnal kas % tidak seimbang (debet %, kredit %)',
            p_bukti, v_dr, v_cr;
    END IF;

    RETURN v_n;
END
$fn$;

GRANT EXECUTE ON FUNCTION public._rebuild_kas_doc_journal(text, date, uuid)
    TO authenticated, service_role;

-- ---------- 2. Trigger INSERT ----------
CREATE OR REPLACE FUNCTION public.tg_kas_harian_post_journal()
RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
    IF COALESCE(NEW.skip_journal, false) THEN
        RETURN NEW;
    END IF;
    PERFORM public._rebuild_kas_doc_journal(
        NEW.bukti_transaksi, NEW.tanggal, NEW.entity_id);
    RETURN NEW;
END $fn$;

DROP TRIGGER IF EXISTS trg_kas_harian_post_journal ON public.kas_harian;
CREATE TRIGGER trg_kas_harian_post_journal
AFTER INSERT ON public.kas_harian
FOR EACH ROW EXECUTE FUNCTION public.tg_kas_harian_post_journal();

-- ---------- 3. Trigger UPDATE (dulu belum ada) ----------
CREATE OR REPLACE FUNCTION public.tg_kas_harian_update_journal()
RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
    -- hanya bangun ulang kalau ada field yang mempengaruhi jurnal
    IF NOT (
           OLD.bukti_transaksi IS DISTINCT FROM NEW.bukti_transaksi
        OR OLD.tanggal         IS DISTINCT FROM NEW.tanggal
        OR OLD.entity_id       IS DISTINCT FROM NEW.entity_id
        OR OLD.nominal         IS DISTINCT FROM NEW.nominal
        OR OLD.jenis_transaksi IS DISTINCT FROM NEW.jenis_transaksi
        OR OLD.kategori        IS DISTINCT FROM NEW.kategori
        OR OLD.keterangan      IS DISTINCT FROM NEW.keterangan
        OR OLD.sumber_tabel    IS DISTINCT FROM NEW.sumber_tabel
        OR OLD.akun_sumber_id  IS DISTINCT FROM NEW.akun_sumber_id
        OR OLD.skip_journal    IS DISTINCT FROM NEW.skip_journal
    ) THEN
        RETURN NEW;
    END IF;

    -- baris manual (skip_journal) punya jurnal sendiri -> jangan diganggu
    IF COALESCE(NEW.skip_journal, false) AND COALESCE(OLD.skip_journal, false) THEN
        RETURN NEW;
    END IF;

    -- kunci dokumen berubah -> bersihkan jurnal dokumen lama
    IF OLD.bukti_transaksi IS DISTINCT FROM NEW.bukti_transaksi
       OR OLD.tanggal IS DISTINCT FROM NEW.tanggal
       OR OLD.entity_id IS DISTINCT FROM NEW.entity_id THEN
        PERFORM public._rebuild_kas_doc_journal(
            OLD.bukti_transaksi, OLD.tanggal, OLD.entity_id);
    END IF;

    PERFORM public._rebuild_kas_doc_journal(
        NEW.bukti_transaksi, NEW.tanggal, NEW.entity_id);
    RETURN NEW;
END $fn$;

DROP TRIGGER IF EXISTS trg_kas_harian_update_journal ON public.kas_harian;
CREATE TRIGGER trg_kas_harian_update_journal
AFTER UPDATE ON public.kas_harian
FOR EACH ROW EXECUTE FUNCTION public.tg_kas_harian_update_journal();

-- ---------- 4. Trigger DELETE ----------
CREATE OR REPLACE FUNCTION public.tg_kas_harian_delete_journal()
RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
    IF COALESCE(OLD.skip_journal, false) THEN
        RETURN OLD;
    END IF;
    PERFORM public._rebuild_kas_doc_journal(
        OLD.bukti_transaksi, OLD.tanggal, OLD.entity_id);
    RETURN OLD;
END $fn$;

-- ---------- 5. Wrapper kompatibilitas ----------
CREATE OR REPLACE FUNCTION public.post_kas_harian_journal(p_kas_id uuid DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER AS $fn$
DECLARE
    h record;
BEGIN
    IF p_kas_id IS NULL THEN
        -- mode lama "posting semua baris" tidak dipakai lagi;
        -- posting selalu per dokumen lewat id baris.
        RETURN 0;
    END IF;

    SELECT * INTO h FROM public.kas_harian WHERE id = p_kas_id;
    IF h.id IS NULL THEN
        RETURN 0;
    END IF;

    RETURN public._rebuild_kas_doc_journal(h.bukti_transaksi, h.tanggal, h.entity_id);
END $fn$;

GRANT EXECUTE ON FUNCTION public.post_kas_harian_journal(uuid)
    TO authenticated, service_role;

COMMIT;

-- ---------- VERIFIKASI ----------
\pset pager off
SELECT '1 jurnal per dokumen (KASDOC)' AS aturan;
SELECT p.proname AS fungsi,
       CASE WHEN p.prosrc LIKE '%KASDOC:%' THEN 'YA' ELSE 'tidak' END AS per_dokumen
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public'
   AND p.proname IN ('_rebuild_kas_doc_journal','post_kas_harian_journal',
                     'tg_kas_harian_post_journal','tg_kas_harian_update_journal',
                     'tg_kas_harian_delete_journal')
 ORDER BY p.proname;

SELECT t.tgname AS trigger_kas_harian
  FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
 WHERE c.relname = 'kas_harian' AND NOT t.tgisinternal
 ORDER BY t.tgname;
