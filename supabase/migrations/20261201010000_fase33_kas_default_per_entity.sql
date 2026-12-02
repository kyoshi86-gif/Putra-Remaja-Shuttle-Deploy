-- ============================================================================
-- fase33: AKUN KAS DEFAULT PER ENTITY (outlet punya petty cash sendiri)
-- Masalah: kas_harian.akun_sumber_id selalu NULL, default kas global = 111001
--          Kas Shuttle -> kas Jombor/Semarang ikut nyasar ke Kas Shuttle.
-- Solusi : tabel kas_default_akun_entity + helper _kas_acc_default(entity)
--          urutan resolusi:
--            1) kas_harian.akun_sumber_id   (baris minta akun khusus)
--            2) kas_default_akun_entity     (per cabang)
--            3) app_settings.KAS_DEFAULT_ACCOUNT_ID (fallback global)
--            4) accounts.code = '111001'
-- Aman dijalankan berulang (idempoten). Tidak menyentuh data jurnal lama.
-- ============================================================================

-- 0) tabel pemetaan entity -> akun kas
CREATE TABLE IF NOT EXISTS public.kas_default_akun_entity (
    entity_id  uuid PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES public.accounts(id) ON UPDATE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.kas_default_akun_entity DISABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kas_default_akun_entity TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kas_default_akun_entity TO authenticated;
GRANT ALL ON public.kas_default_akun_entity TO service_role;

-- 1) seed 3 cabang (dicocokkan via kode, bukan UUID)
INSERT INTO public.kas_default_akun_entity (entity_id, account_id)
SELECT e.id, a.id
  FROM (VALUES ('PUSAT','111001'), ('JOM','111003'), ('SMG','111004')) AS m(ent_kode, acc_kode)
  JOIN public.entities e ON e.kode = m.ent_kode
  JOIN public.accounts a ON a.code = m.acc_kode
ON CONFLICT (entity_id) DO UPDATE
   SET account_id = EXCLUDED.account_id,
       updated_at = now();

-- 1b) seed mapping kategori pendapatan tiket/paket OUTLET
--      (manual kas harian, sumber_tabel null). Supaya transaksi penjualan
--      outlet tercatat ke akun pendapatan yang benar, bukan fallback 410013.
INSERT INTO public.kas_harian_akun_mapping (kategori, jenis_transaksi, account_id, sumber_tabel)
SELECT m.kat, m.jenis, a.id, NULL
FROM (VALUES
  ('Pendapatan Tiket Outlet Semarang','debet'),
  ('Pendapatan Tiket Outlet Jombor','debet'),
  ('Pendapatan Paket Outlet Semarang','debet'),
  ('Pendapatan Paket Outlet Jombor','debet')
) AS m(kat,jenis)
JOIN public.accounts a ON a.code = CASE
  WHEN m.kat LIKE '%Jombor%' AND m.kat LIKE '%Tiket%' THEN '410002'
  WHEN m.kat LIKE '%Semarang%' AND m.kat LIKE '%Tiket%' THEN '410003'
  WHEN m.kat LIKE '%Jombor%' AND m.kat LIKE '%Paket%' THEN '410010'
  WHEN m.kat LIKE '%Semarang%' AND m.kat LIKE '%Paket%' THEN '410011'
END
WHERE NOT EXISTS (
  SELECT 1 FROM public.kas_harian_akun_mapping x
  WHERE x.sumber_tabel IS NULL AND x.kategori = m.kat AND x.jenis_transaksi = m.jenis
);

-- 2) helper resolusi akun kas per entity
CREATE OR REPLACE FUNCTION public._kas_acc_default(p_entity uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
AS $function$
DECLARE
    v_acc uuid;
BEGIN
    IF p_entity IS NOT NULL THEN
        SELECT account_id INTO v_acc
          FROM public.kas_default_akun_entity
         WHERE entity_id = p_entity;
        IF v_acc IS NOT NULL THEN
            RETURN v_acc;
        END IF;
    END IF;

    SELECT value::uuid INTO v_acc
      FROM public.app_settings WHERE key = 'KAS_DEFAULT_ACCOUNT_ID';
    IF v_acc IS NOT NULL THEN
        RETURN v_acc;
    END IF;

    SELECT id INTO v_acc FROM public.accounts WHERE code = '111001';
    RETURN v_acc;
END
$function$;

-- 3) patch fungsi mesin jurnal
-- 3a) _rebuild_kas_doc_journal
CREATE OR REPLACE FUNCTION public._rebuild_kas_doc_journal(p_bukti text, p_tanggal date, p_entity uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_key         text;
    v_acc_default uuid;
    v_expense     uuid;
    v_card        uuid;
    v_head        record;
    v_journal     uuid;
    v_dr          numeric := 0;
    v_cr          numeric := 0;
    v_n           int := 0;
    v_et_total    numeric := 0;
    v_et_premi    int;
    v_et_driver   text;
    v_et_polisi   text;
    v_et_user     text;
    v_desc        text;
    v_user        text;
BEGIN
    v_key := 'KASDOC:' || COALESCE(p_bukti, '')
             || ':' || p_tanggal::text
             || ':' || COALESCE(p_entity::text, '-');

    v_acc_default := public._kas_acc_default(p_entity);

    SELECT id INTO v_expense FROM public.accounts WHERE code = '520004';
    SELECT id INTO v_card    FROM public.accounts WHERE code = '112009';

    -- Header: baris kas pertama dokumen (kalau ada)
    SELECT * INTO v_head
      FROM public.kas_harian
     WHERE bukti_transaksi IS NOT DISTINCT FROM p_bukti
       AND tanggal = p_tanggal
       AND entity_id IS NOT DISTINCT FROM p_entity
     ORDER BY urutan NULLS LAST, created_at
     LIMIT 1;

    -- E-toll non-tunai dokumen ini (premi_driver.biaya_etoll)
    SELECT COALESCE(SUM(pd.biaya_etoll), 0),
           MIN(pd.id),
           (ARRAY_AGG(pd.driver    ORDER BY pd.id))[1],
           (ARRAY_AGG(pd.no_polisi ORDER BY pd.id))[1],
           (ARRAY_AGG(pd.user_id   ORDER BY pd.id))[1]
      INTO v_et_total, v_et_premi, v_et_driver, v_et_polisi, v_et_user
      FROM public.premi_driver pd
     WHERE pd.no_premi_driver IS NOT DISTINCT FROM p_bukti
       AND pd.tanggal = p_tanggal
       AND pd.entity_id IS NOT DISTINCT FROM p_entity
       AND COALESCE(pd.biaya_etoll, 0) > 0;

    IF v_expense IS NULL OR v_card IS NULL THEN
        v_et_total := 0;
    END IF;

    -- Hapus jurnal lama dokumen ini:
    --   a) jurnal dokumen (posting_key KASDOC:...)
    --   b) jurnal per-baris gaya lama (source_id = id baris kas dokumen ini)
    --   c) jurnal E-toll terpisah (ETOLL:<premi_driver.id>)
    -- Baris skip_journal dikecualikan supaya jurnal manual tidak ikut terhapus.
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

    DELETE FROM public.journals j
     WHERE j.posting_key IN (
              SELECT 'ETOLL:' || pd.id::text
                FROM public.premi_driver pd
               WHERE pd.no_premi_driver IS NOT DISTINCT FROM p_bukti
                 AND pd.tanggal = p_tanggal
                 AND pd.entity_id IS NOT DISTINCT FROM p_entity );

    -- Tidak ada baris kas DAN tidak ada e-toll -> tidak ada jurnal
    IF v_head.id IS NULL AND COALESCE(v_et_total, 0) <= 0 THEN
        RETURN 0;
    END IF;

    IF v_head.id IS NOT NULL THEN
        v_desc := LEFT(COALESCE(NULLIF(v_head.keterangan, ''),
                                NULLIF(v_head.kategori, ''),
                                'Kas Harian ' || COALESCE(p_bukti, '')), 500);
        v_user := v_head.user_id;
    ELSE
        v_desc := LEFT('Biaya E-toll ' || COALESCE(v_et_driver, '')
                       || ' ' || COALESCE(v_et_polisi, ''), 500);
        v_user := v_et_user;
    END IF;

    INSERT INTO public.journals
        (id, tanggal, description, reference, created_at, entity_id,
         source_type, source_id, posting_key, posted_at, posted_by, user_id)
    VALUES
        (gen_random_uuid(), p_tanggal, v_desc, p_bukti, now(), p_entity,
         'KAS_HARIAN', NULL, v_key, now(),
         COALESCE((SELECT cu.name FROM public.custom_users cu
                    WHERE cu.id = v_user), v_user),
         v_user)
    RETURNING id INTO v_journal;

    WITH k AS (
        SELECT kh.id, kh.jenis_transaksi, kh.nominal, kh.keterangan,
               kh.kategori, kh.sumber_tabel,
               COALESCE(kh.akun_sumber_id, public._kas_acc_default(kh.entity_id), v_acc_default) AS kas_acc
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
        UNION ALL
        -- E-toll NON-TUNAI (FLEET FLAZZ) ikut dalam jurnal dokumen yang sama
        SELECT v_expense, v_et_total, 0::numeric,
               'Biaya E-toll ' || COALESCE(p_bukti, '')
          WHERE COALESCE(v_et_total, 0) > 0
        UNION ALL
        SELECT v_card, 0::numeric, v_et_total,
               'FLEET FLAZZ ' || COALESCE(p_bukti, '')
          WHERE COALESCE(v_et_total, 0) > 0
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
        -- 1) AKUN KAS: hanya SEKALI, nilai NETO (tidak ada kas masuk fiktif)
        SELECT a.account_id,
               GREATEST(a.dr - a.cr, 0) AS dr,
               GREATEST(a.cr - a.dr, 0) AS cr,
               LEFT(COALESCE(NULLIF(a.ket, ''),
                             'Kas neto ' || COALESCE(p_bukti, '')), 500) AS ket
          FROM agg a
         WHERE a.account_id IN (SELECT kas_acc FROM kas_set)
        UNION ALL
        -- 2) AKUN LAIN: tetap BRUTO, dipecah per sisi (constraint debit/kredit)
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
$function$;

-- 3b) _rebuild_kas_doc_journal_ex
CREATE OR REPLACE FUNCTION public._rebuild_kas_doc_journal_ex(p_bukti text, p_tanggal date, p_entity uuid, p_etoll_mode text DEFAULT 'premi'::text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_key         text;
    v_acc_default uuid;
    v_expense     uuid;
    v_card        uuid;
    v_head        record;
    v_journal     uuid;
    v_dr          numeric := 0;
    v_cr          numeric := 0;
    v_n           int := 0;
    v_et_total    numeric := 0;
    v_et_lines    jsonb := '[]'::jsonb;
    v_et_premi    int;
    v_et_driver   text;
    v_et_polisi   text;
    v_et_user     text;
    v_desc        text;
    v_user        text;
BEGIN
    v_key := 'KASDOC:' || COALESCE(p_bukti, '')
             || ':' || p_tanggal::text
             || ':' || COALESCE(p_entity::text, '-');

    v_acc_default := public._kas_acc_default(p_entity);

    SELECT id INTO v_expense FROM public.accounts WHERE code = '520004';
    SELECT id INTO v_card    FROM public.accounts WHERE code = '112009';

    -- Header: baris kas pertama dokumen (kalau ada)
    SELECT * INTO v_head
      FROM public.kas_harian
     WHERE bukti_transaksi IS NOT DISTINCT FROM p_bukti
       AND tanggal = p_tanggal
       AND entity_id IS NOT DISTINCT FROM p_entity
     ORDER BY urutan NULLS LAST, created_at
     LIMIT 1;

    IF lower(COALESCE(p_etoll_mode, 'premi')) = 'jurnal' THEN
        -- MODE HISTORIS: pakai baris E-toll yang sudah ada di jurnal
        SELECT COALESCE(jsonb_agg(jsonb_build_object(
                   'account_id',  d.account_id,
                   'debit',       COALESCE(d.debit, 0),
                   'credit',      COALESCE(d.credit, 0),
                   'description', LEFT(COALESCE(d.description, 'E-toll'), 500))), '[]'::jsonb)
          INTO v_et_lines
          FROM public.journals j
          JOIN public.journal_details d ON d.journal_id = j.id
         WHERE j.posting_key LIKE 'ETOLL:%'
           AND j.reference IS NOT DISTINCT FROM p_bukti
           AND j.tanggal = p_tanggal
           AND j.entity_id IS NOT DISTINCT FROM p_entity;

        v_et_total := 0;
        IF jsonb_array_length(v_et_lines) > 0 THEN
            v_desc := LEFT('Biaya E-toll ' || COALESCE(p_bukti, ''), 500);
        END IF;
    ELSE
        -- MODE TRANSAKSI BARU: E-toll non-tunai dari premi_driver
        SELECT COALESCE(SUM(pd.biaya_etoll), 0),
               MIN(pd.id),
               (ARRAY_AGG(pd.driver    ORDER BY pd.id))[1],
               (ARRAY_AGG(pd.no_polisi ORDER BY pd.id))[1],
               (ARRAY_AGG(pd.user_id   ORDER BY pd.id))[1]
          INTO v_et_total, v_et_premi, v_et_driver, v_et_polisi, v_et_user
          FROM public.premi_driver pd
         WHERE pd.no_premi_driver IS NOT DISTINCT FROM p_bukti
           AND pd.tanggal = p_tanggal
           AND pd.entity_id IS NOT DISTINCT FROM p_entity
           AND COALESCE(pd.biaya_etoll, 0) > 0;

        IF v_expense IS NULL OR v_card IS NULL THEN
            v_et_total := 0;
        END IF;
    END IF;

    -- Hapus jurnal lama dokumen ini:
    --   a) jurnal dokumen (posting_key KASDOC:...)
    --   b) jurnal per-baris gaya lama (source_id = id baris kas dokumen ini)
    --   c) jurnal E-toll terpisah (ETOLL:<premi_driver.id>)
    -- Baris skip_journal dikecualikan supaya jurnal manual tidak ikut terhapus.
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

    DELETE FROM public.journals j
     WHERE j.posting_key IN (
              SELECT 'ETOLL:' || pd.id::text
                FROM public.premi_driver pd
               WHERE pd.no_premi_driver IS NOT DISTINCT FROM p_bukti
                 AND pd.tanggal = p_tanggal
                 AND pd.entity_id IS NOT DISTINCT FROM p_entity );

    -- Tidak ada baris kas DAN tidak ada e-toll -> tidak ada jurnal
    IF v_head.id IS NULL
       AND COALESCE(v_et_total, 0) <= 0
       AND jsonb_array_length(v_et_lines) = 0 THEN
        RETURN 0;
    END IF;

    IF v_head.id IS NOT NULL THEN
        v_desc := LEFT(COALESCE(NULLIF(v_head.keterangan, ''),
                                NULLIF(v_head.kategori, ''),
                                'Kas Harian ' || COALESCE(p_bukti, '')), 500);
        v_user := v_head.user_id;
    ELSE
        v_desc := LEFT(COALESCE(v_desc,
                       'Biaya E-toll ' || COALESCE(v_et_driver, '')
                       || ' ' || COALESCE(v_et_polisi, '')), 500);
        v_user := v_et_user;
    END IF;

    INSERT INTO public.journals
        (id, tanggal, description, reference, created_at, entity_id,
         source_type, source_id, posting_key, posted_at, posted_by, user_id)
    VALUES
        (gen_random_uuid(), p_tanggal, v_desc, p_bukti, now(), p_entity,
         'KAS_HARIAN', NULL, v_key, now(),
         COALESCE((SELECT cu.name FROM public.custom_users cu
                    WHERE cu.id = v_user), v_user),
         v_user)
    RETURNING id INTO v_journal;

    WITH k AS (
        SELECT kh.id, kh.jenis_transaksi, kh.nominal, kh.keterangan,
               kh.kategori, kh.sumber_tabel,
               COALESCE(kh.akun_sumber_id, public._kas_acc_default(kh.entity_id), v_acc_default) AS kas_acc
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
        UNION ALL
        -- E-toll NON-TUNAI (FLEET FLAZZ) ikut dalam jurnal dokumen yang sama
        SELECT v_expense, v_et_total, 0::numeric,
               'Biaya E-toll ' || COALESCE(p_bukti, '')
          WHERE COALESCE(v_et_total, 0) > 0
        UNION ALL
        SELECT v_card, 0::numeric, v_et_total,
               'FLEET FLAZZ ' || COALESCE(p_bukti, '')
          WHERE COALESCE(v_et_total, 0) > 0
        UNION ALL
        -- MODE HISTORIS: baris E-toll yang sudah ada, dipindahkan apa adanya
        SELECT (e->>'account_id')::uuid,
               COALESCE((e->>'debit')::numeric, 0),
               COALESCE((e->>'credit')::numeric, 0),
               COALESCE(e->>'description', 'E-toll')
          FROM jsonb_array_elements(v_et_lines) e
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
        -- 1) AKUN KAS: hanya SEKALI, nilai NETO (tidak ada kas masuk fiktif)
        SELECT a.account_id,
               GREATEST(a.dr - a.cr, 0) AS dr,
               GREATEST(a.cr - a.dr, 0) AS cr,
               LEFT(COALESCE(NULLIF(a.ket, ''),
                             'Kas neto ' || COALESCE(p_bukti, '')), 500) AS ket
          FROM agg a
         WHERE a.account_id IN (SELECT kas_acc FROM kas_set)
        UNION ALL
        -- 2) AKUN LAIN: tetap BRUTO, dipecah per sisi (constraint debit/kredit)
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
$function$;

-- 3c) _fold_kas_doc_journal
CREATE OR REPLACE FUNCTION public._fold_kas_doc_journal(p_bukti text, p_tanggal date, p_entity uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_key      text;
    v_n        int := 0;
    v_members  int := 0;
    v_head     uuid;
    v_acc_def  uuid;
    v_kas      uuid[];
    v_lines    jsonb;
    v_dr       numeric := 0;
    v_cr       numeric := 0;
BEGIN
    v_key := 'KASDOC:' || COALESCE(p_bukti, '')
             || ':' || p_tanggal::text
             || ':' || COALESCE(p_entity::text, '-');

    v_acc_def := public._kas_acc_default(p_entity);

    -- Akun kas dokumen ini (untuk dinetokan jadi 1 baris)
    SELECT array_agg(DISTINCT COALESCE(kh.akun_sumber_id, public._kas_acc_default(kh.entity_id), v_acc_def))
      INTO v_kas
      FROM public.kas_harian kh
     WHERE kh.bukti_transaksi IS NOT DISTINCT FROM p_bukti
       AND kh.tanggal = p_tanggal
       AND kh.entity_id IS NOT DISTINCT FROM p_entity;
    v_kas := COALESCE(v_kas, ARRAY[v_acc_def]);

    -- Berapa jurnal dalam grup dokumen ini
    SELECT count(*) INTO v_members
      FROM public.journals j
     WHERE j.source_type = 'KAS_HARIAN'
       AND j.reference IS NOT DISTINCT FROM p_bukti
       AND j.tanggal = p_tanggal
       AND j.entity_id IS NOT DISTINCT FROM p_entity;

    IF v_members <= 1 THEN
        RETURN 0;   -- sudah 1 header, tidak perlu dilipat
    END IF;

    -- Pilih header: utamakan yang sudah KASDOC, kalau tidak ada ambil terlama
    SELECT j.id INTO v_head
      FROM public.journals j
     WHERE j.source_type = 'KAS_HARIAN'
       AND j.reference IS NOT DISTINCT FROM p_bukti
       AND j.tanggal = p_tanggal
       AND j.entity_id IS NOT DISTINCT FROM p_entity
     ORDER BY (j.posting_key = v_key) DESC, j.created_at, j.id
     LIMIT 1;

    IF v_head IS NULL THEN
        RETURN 0;
    END IF;

    -- Rekap baris yang SUDAH ADA, per akun (angka apa adanya)
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
               'acc', x.account_id,
               'dr',  x.dr,
               'cr',  x.cr,
               'ket', x.ket)), '[]'::jsonb)
      INTO v_lines
      FROM (
        SELECT d.account_id,
               SUM(COALESCE(d.debit, 0))  AS dr,
               SUM(COALESCE(d.credit, 0)) AS cr,
               LEFT(string_agg(DISTINCT NULLIF(d.description, ''), '; '), 500) AS ket
          FROM public.journals j
          JOIN public.journal_details d ON d.journal_id = j.id
         WHERE j.source_type = 'KAS_HARIAN'
           AND j.reference IS NOT DISTINCT FROM p_bukti
           AND j.tanggal = p_tanggal
           AND j.entity_id IS NOT DISTINCT FROM p_entity
         GROUP BY d.account_id
      ) x;

    -- Hapus detail & jurnal lain dalam grup (header dipertahankan)
    DELETE FROM public.journal_details d
     WHERE d.journal_id IN (
              SELECT j.id FROM public.journals j
               WHERE j.source_type = 'KAS_HARIAN'
                 AND j.reference IS NOT DISTINCT FROM p_bukti
                 AND j.tanggal = p_tanggal
                 AND j.entity_id IS NOT DISTINCT FROM p_entity);

    DELETE FROM public.journals j
     WHERE j.source_type = 'KAS_HARIAN'
       AND j.reference IS NOT DISTINCT FROM p_bukti
       AND j.tanggal = p_tanggal
       AND j.entity_id IS NOT DISTINCT FROM p_entity
       AND j.id <> v_head;

    -- Header memakai posting_key dokumen (anti dobel)
    UPDATE public.journals
       SET posting_key = v_key
     WHERE id = v_head
       AND posting_key IS DISTINCT FROM v_key;

    -- Tulis ulang detail: kas = neto 1 baris, akun lain = bruto & DIPECAH per sisi
    -- (constraint check_debit_credit menolak baris yang berisi debet dan kredit sekaligus)
    INSERT INTO public.journal_details (journal_id, account_id, debit, credit, description)
    SELECT v_head,
           l.acc,
           GREATEST(COALESCE(l.dr,0) - COALESCE(l.cr,0), 0),
           GREATEST(COALESCE(l.cr,0) - COALESCE(l.dr,0), 0),
           LEFT(COALESCE(NULLIF(l.ket, ''),
                          'Kas neto ' || COALESCE(p_bukti, '')), 500)
      FROM jsonb_to_recordset(v_lines)
           AS l(acc uuid, dr numeric, cr numeric, ket text)
     WHERE l.acc = ANY (v_kas)
       AND (COALESCE(l.dr,0) - COALESCE(l.cr,0) <> 0)
    UNION ALL
    SELECT v_head, l.acc, COALESCE(l.dr,0), 0::numeric, LEFT(COALESCE(l.ket, ''), 500)
      FROM jsonb_to_recordset(v_lines)
           AS l(acc uuid, dr numeric, cr numeric, ket text)
     WHERE NOT (l.acc = ANY (v_kas))
       AND COALESCE(l.dr,0) > 0
    UNION ALL
    SELECT v_head, l.acc, 0::numeric, COALESCE(l.cr,0), LEFT(COALESCE(l.ket, ''), 500)
      FROM jsonb_to_recordset(v_lines)
           AS l(acc uuid, dr numeric, cr numeric, ket text)
     WHERE NOT (l.acc = ANY (v_kas))
       AND COALESCE(l.cr,0) > 0;

    GET DIAGNOSTICS v_n = ROW_COUNT;

    SELECT COALESCE(SUM(debit),0), COALESCE(SUM(credit),0)
      INTO v_dr, v_cr
      FROM public.journal_details WHERE journal_id = v_head;

    IF abs(v_dr - v_cr) > 0.01 THEN
        RAISE EXCEPTION 'Fold % (%) tidak seimbang: debet % vs kredit %',
            p_bukti, p_tanggal, v_dr, v_cr;
    END IF;

    RETURN v_members;   -- jumlah jurnal yang dilipat jadi 1
END
$function$;

-- 3d) post_kas_harian_manual_journal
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
         COALESCE(NULLIF(h.keterangan, ''), 'Kas ' || h.jenis_transaksi),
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
        VALUES (v_journal, v_acc_kas, v_total, 0, 'Kas masuk');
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
        VALUES (v_journal, v_acc_kas, 0, v_total, 'Kas keluar');
    END IF;

    RETURN v_cnt + 1;
END $function$;

-- 4) verifikasi
SELECT 'ENTITY_MAP' AS cek,
       e.kode || ' -> ' || a.code || ' ' || a.name AS isi
  FROM public.kas_default_akun_entity m
  JOIN public.entities e ON e.id = m.entity_id
  JOIN public.accounts a ON a.id = m.account_id
 ORDER BY e.kode;
