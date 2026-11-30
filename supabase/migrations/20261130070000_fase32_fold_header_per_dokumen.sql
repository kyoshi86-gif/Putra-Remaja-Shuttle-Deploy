-- ============================================================================
-- FASE32 — FOLD: 1 HEADER JURNAL PER DOKUMEN UNTUK DATA HISTORIS
-- ----------------------------------------------------------------------------
-- Berbeda dengan fase29/30/31 (yang MEMBANGUN ULANG jurnal dari kas_harian
-- sehingga mapping akun bisa bergeser), fase32 hanya MELIPAT jurnal yang sudah
-- ada: semua baris detail dari beberapa jurnal dalam satu grup dokumen
-- dijumlahkan per akun, lalu ditulis ke SATU jurnal header.
--
-- Jaminan: NET per akun 100% identik (tidak ada angka akuntansi yang berubah),
-- hanya jumlah record journals yang menyusut. Akun kas dinetokan jadi 1 baris
-- satu sisi (sesuai konsep user), akun lain tetap bruto per sisi.
-- Aman diulang (idempoten): grup yang sudah 1 jurnal tidak diapa-apakan.
-- ============================================================================

CREATE OR REPLACE FUNCTION public._fold_kas_doc_journal(
    p_bukti text, p_tanggal date, p_entity uuid)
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

    SELECT id INTO v_acc_def FROM public.accounts WHERE code = '111001';

    -- Akun kas dokumen ini (untuk dinetokan jadi 1 baris)
    SELECT array_agg(DISTINCT COALESCE(kh.akun_sumber_id, v_acc_def))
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
           LEFT('Kas neto ' || COALESCE(p_bukti, ''), 500)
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

GRANT EXECUTE ON FUNCTION public._fold_kas_doc_journal(text, date, uuid)
    TO authenticated, service_role;

SELECT 'fungsi _fold_kas_doc_journal' AS objek,
       to_regprocedure('public._fold_kas_doc_journal(text,date,uuid)')::text AS ada;
