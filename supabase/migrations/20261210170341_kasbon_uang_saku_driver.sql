-- ============================================================
-- FASE 41 — KASBON UANG SAKU DRIVER (KUS-...) & KONVERSI KE UANG SAKU
-- ------------------------------------------------------------
-- 1. Menambah kolom metadata Surat Jalan & rincian uang saku pada public.kasbon
--    (100% additive, default 'REGULER' sehingga kasbon lama tidak terdampak).
-- 2. Memperkaya keterangan baris jurnal Cash Advance / Sisa Kasbon di
--    public._rebuild_kas_doc_journal agar membawa keterangan asli dokumen
--    (mis. "Realisasi Kasbon Uang Saku KUS-001-1226 (-> US052-1226)") serta
--    memastikan reklasifikasi otomatis Cash Advance (111002) -> Uang Muka Sangu (113003)
--    saat Kasbon Uang Saku dikonversi menjadi Uang Saku Driver.
-- ============================================================

ALTER TABLE public.kasbon
  ADD COLUMN IF NOT EXISTS jenis_kasbon text NOT NULL DEFAULT 'REGULER',
  ADD COLUMN IF NOT EXISTS no_surat_jalan text,
  ADD COLUMN IF NOT EXISTS tanggal_berangkat date,
  ADD COLUMN IF NOT EXISTS tanggal_kembali date,
  ADD COLUMN IF NOT EXISTS driver text,
  ADD COLUMN IF NOT EXISTS crew text,
  ADD COLUMN IF NOT EXISTS no_polisi text,
  ADD COLUMN IF NOT EXISTS kode_unit text,
  ADD COLUMN IF NOT EXISTS kode_rute text,
  ADD COLUMN IF NOT EXISTS bbm numeric(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS uang_makan numeric(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS parkir numeric(18,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS kartu_etoll text,
  ADD COLUMN IF NOT EXISTS uang_saku_id bigint,
  ADD COLUMN IF NOT EXISTS no_uang_saku text;

CREATE INDEX IF NOT EXISTS idx_kasbon_jenis_status_entity
  ON public.kasbon (entity_id, jenis_kasbon, status);

CREATE INDEX IF NOT EXISTS idx_kasbon_uang_saku_id
  ON public.kasbon (uang_saku_id)
  WHERE uang_saku_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public._rebuild_kas_doc_journal(p_bukti text, p_tanggal date, p_entity uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$DECLARE
    v_key           text;
    v_acc_default   uuid;
    v_expense       uuid;
    v_card          uuid;
    v_head          record;
    v_journal       uuid;
    v_dr            numeric := 0;
    v_cr            numeric := 0;
    v_n             int := 0;
    v_et_total      numeric := 0;
    v_et_premi      int;
    v_et_driver     text;
    v_et_polisi     text;
    v_et_user       text;
    v_desc          text;
    v_user          text;
    v_ca            uuid;
    v_kb_hdr_cnt    int := 0;
    v_kb_header     numeric := 0;
    v_kb_header_ket text;
    v_kb_sisa       numeric := 0;
    v_kb_sisa_ket   text;
    v_kb_real       numeric := 0;
    v_kb_items      numeric := 0;
    v_kb_return     numeric := 0;
    v_kb_return_ket text;
BEGIN
    v_key := 'KASDOC:' || COALESCE(p_bukti, '')
             || ':' || p_tanggal::text
             || ':' || COALESCE(p_entity::text, '-');

    v_acc_default := public._kas_acc_default(p_entity);

    SELECT id INTO v_expense FROM public.accounts WHERE code = '520004';
    SELECT id INTO v_card    FROM public.accounts WHERE code = '112009';
    SELECT id INTO v_ca      FROM public.accounts WHERE code = '111002';

    -- Header: utamakan baris utama (non-kasbon_realisasi%) bila digabung dalam 1 dokumen (mis. konversi KUS -> US)
    SELECT * INTO v_head
      FROM public.kas_harian
     WHERE bukti_transaksi IS NOT DISTINCT FROM p_bukti
       AND tanggal = p_tanggal
       AND entity_id IS NOT DISTINCT FROM p_entity
     ORDER BY (COALESCE(sumber_tabel, '') LIKE 'kasbon_realisasi%'), urutan NULLS LAST, created_at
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

    -- Komponen realisasi kasbon (Opsi B: pokok = header + sisa)
    SELECT COUNT(*),
           COALESCE(MAX(kh.nominal), 0),
           LEFT(string_agg(DISTINCT NULLIF(trim(kh.keterangan), ''), '; '), 500)
      INTO v_kb_hdr_cnt, v_kb_header, v_kb_header_ket
      FROM public.kas_harian kh
     WHERE kh.bukti_transaksi IS NOT DISTINCT FROM p_bukti
       AND kh.tanggal = p_tanggal
       AND kh.entity_id IS NOT DISTINCT FROM p_entity
       AND kh.sumber_tabel = 'kasbon_realisasi_header'
       AND NOT COALESCE(kh.skip_journal, false);

    SELECT COALESCE(SUM(kh.nominal), 0),
           LEFT(string_agg(DISTINCT NULLIF(trim(kh.keterangan), ''), '; '), 500)
      INTO v_kb_sisa, v_kb_sisa_ket
      FROM public.kas_harian kh
     WHERE kh.bukti_transaksi IS NOT DISTINCT FROM p_bukti
       AND kh.tanggal = p_tanggal
       AND kh.entity_id IS NOT DISTINCT FROM p_entity
       AND kh.sumber_tabel = 'kasbon_realisasi_sisa'
       AND NOT COALESCE(kh.skip_journal, false);

    SELECT COALESCE(SUM(kh.nominal), 0)
      INTO v_kb_items
      FROM public.kas_harian kh
     WHERE kh.bukti_transaksi IS NOT DISTINCT FROM p_bukti
       AND kh.tanggal = p_tanggal
       AND kh.entity_id IS NOT DISTINCT FROM p_entity
       AND kh.sumber_tabel = 'kasbon_realisasi_item'
       AND NOT COALESCE(kh.skip_journal, false);

    IF v_kb_hdr_cnt > 0 THEN
        v_kb_real := v_kb_header + v_kb_sisa;
    ELSE
        v_kb_real := 0;
    END IF;

    -- Pengembalian penuh kasbon (tanpa kasbon_realisasi_header & tanpa item biaya):
    IF v_kb_hdr_cnt = 0 AND COALESCE(v_kb_items, 0) = 0 AND v_kb_sisa > 0 THEN
        v_kb_return := v_kb_sisa;
        v_kb_return_ket := v_kb_sisa_ket;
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
           -- baris kasbon diurus terpisah di bawah (header/items/sisa)
           AND COALESCE(kh.sumber_tabel, '') NOT LIKE 'kasbon_realisasi%'
    ),
    manual AS (
        SELECT k.id AS kas_id, k.jenis_transaksi, k.keterangan, k.kas_acc,
               d.account_id, d.nominal, d.keterangan AS ket_baris
          FROM k
          JOIN public.kas_harian_detail d ON d.kas_harian_id = k.id
         WHERE d.account_id IS NOT NULL
           AND COALESCE(d.nominal, 0) > 0
    ),
    res AS (
        SELECT k.*,
               COALESCE(
                   -- pengambilan kasbon SELALU ke Cash Advance (bukan Piutang Karyawan)
                   CASE WHEN k.sumber_tabel = 'kasbon' THEN v_ca END,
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
                                         THEN '410013' ELSE '610099' END)
               ) AS lawan_acc
          FROM k
    ),
    kas_set AS (SELECT DISTINCT kas_acc FROM res),
    lines AS (
        -- (a) AKUN KAS: neto per sisi (tanpa baris manual)
        SELECT res.kas_acc AS account_id,
               CASE WHEN res.jenis_transaksi = 'debet' THEN res.nominal ELSE 0 END AS dr,
               CASE WHEN res.jenis_transaksi = 'debet' THEN 0 ELSE res.nominal END AS cr,
               res.keterangan
          FROM res
         WHERE NOT EXISTS (SELECT 1 FROM manual mm WHERE mm.kas_id = res.id)
        UNION ALL
        -- (b) MANUAL: baris kas (keterangan asli baris)
        SELECT m.kas_acc,
               CASE WHEN m.jenis_transaksi = 'debet' THEN m.nominal ELSE 0 END,
               CASE WHEN m.jenis_transaksi = 'debet' THEN 0 ELSE m.nominal END,
               COALESCE(NULLIF(m.ket_baris, ''), m.keterangan)
          FROM manual m
        UNION ALL
        -- (c) MANUAL: akun lawan pilihan user
        SELECT m.account_id,
               CASE WHEN m.jenis_transaksi = 'debet' THEN 0 ELSE m.nominal END,
               CASE WHEN m.jenis_transaksi = 'debet' THEN m.nominal ELSE 0 END,
               COALESCE(NULLIF(m.ket_baris, ''), m.keterangan)
          FROM manual m
        UNION ALL
        -- (d) NON-MANUAL: akun lawan dari mapping / pola / fallback
        SELECT res.lawan_acc,
               CASE WHEN res.jenis_transaksi = 'debet' THEN 0 ELSE res.nominal END,
               CASE WHEN res.jenis_transaksi = 'debet' THEN res.nominal ELSE 0 END,
               res.keterangan
          FROM res
         WHERE NOT EXISTS (SELECT 1 FROM manual mm WHERE mm.kas_id = res.id)
        UNION ALL
        -- (e1) REALISASI KASBON: item -> akun lawan pilihan user (DEBET)
        SELECT COALESCE(
                   (SELECT d.account_id FROM public.kas_harian_detail d
                     WHERE d.kas_harian_id = kh.id ORDER BY d.id LIMIT 1),
                   (SELECT m.account_id FROM public.kas_harian_akun_mapping m
                     WHERE COALESCE(m.sumber_tabel,'') = COALESCE(kh.sumber_tabel,'')
                       AND m.kategori = kh.kategori
                       AND m.jenis_transaksi = kh.jenis_transaksi
                     LIMIT 1),
                   (SELECT m.account_id FROM public.kas_harian_akun_mapping m
                     WHERE m.sumber_tabel IS NULL
                       AND m.kategori = kh.kategori
                       AND m.jenis_transaksi = kh.jenis_transaksi
                     LIMIT 1),
                   (SELECT a.id FROM public.accounts a
                     WHERE a.code = CASE WHEN kh.jenis_transaksi = 'debet'
                                         THEN '410013' ELSE '610099' END)
                  ) AS account_id,
               kh.nominal, 0::numeric, kh.keterangan
          FROM public.kas_harian kh
         WHERE kh.bukti_transaksi IS NOT DISTINCT FROM p_bukti
           AND kh.tanggal = p_tanggal
           AND kh.entity_id IS NOT DISTINCT FROM p_entity
           AND kh.sumber_tabel = 'kasbon_realisasi_item'
           AND NOT COALESCE(kh.skip_journal, false)
           AND COALESCE(kh.nominal, 0) > 0
        UNION ALL
        -- (e2) REALISASI KASBON: Cash Advance (KREDIT) = pokok kasbon (header + sisa)
        SELECT v_ca, 0::numeric, v_kb_real,
               COALESCE(NULLIF(v_kb_header_ket, ''), 'Realisasi Kasbon ' || COALESCE(p_bukti, ''))
          WHERE v_kb_real > 0
        UNION ALL
        -- (e3) SISA kasbon kembali ke kas (DEBET)
        SELECT v_acc_default, v_kb_real - v_kb_items, 0::numeric,
               COALESCE(NULLIF(v_kb_sisa_ket, ''), NULLIF(v_kb_header_ket, ''), 'Sisa Kasbon ' || COALESCE(p_bukti, ''))
          WHERE v_kb_real > v_kb_items
        UNION ALL
        -- (e4) KELEBIHAN realisasi dibayar tunai dari kas (KREDIT)
        SELECT v_acc_default, 0::numeric, v_kb_items - v_kb_real,
               'Kelebihan realisasi kasbon ' || COALESCE(p_bukti, '')
          WHERE v_kb_items > v_kb_real
        UNION ALL
        -- (e5) PENGEMBALIAN PENUH KASBON: Kas Shuttle (DEBET) & Cash Advance (KREDIT)
        SELECT COALESCE(v_head.akun_sumber_id, v_acc_default), v_kb_return, 0::numeric,
               COALESCE(NULLIF(v_kb_return_ket, ''), 'Pengembalian Kasbon ' || COALESCE(p_bukti, ''))
          WHERE v_kb_return > 0
        UNION ALL
        SELECT v_ca, 0::numeric, v_kb_return,
               COALESCE(NULLIF(v_kb_return_ket, ''), 'Pengembalian Kasbon ' || COALESCE(p_bukti, ''))
          WHERE v_kb_return > 0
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
               string_agg(DISTINCT NULLIF(keterangan, ''), '; ') AS ket,
               (array_agg(NULLIF(keterangan, '')
                          ORDER BY GREATEST(dr, cr) DESC NULLS LAST))[1] AS ket_top
          FROM lines
         GROUP BY account_id
    ),
    fin AS (
        -- 1) AKUN KAS: hanya SEKALI, nilai NETO (tidak ada kas masuk fiktif)
        SELECT a.account_id,
               GREATEST(a.dr - a.cr, 0) AS dr,
               GREATEST(a.cr - a.dr, 0) AS cr,
               LEFT(COALESCE(NULLIF(a.ket_top, ''), NULLIF(a.ket, ''),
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

GRANT EXECUTE ON FUNCTION public._rebuild_kas_doc_journal(text, date, uuid) TO anon, authenticated, service_role;
