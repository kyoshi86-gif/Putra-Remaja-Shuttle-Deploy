-- ============================================================
-- FASE 36 — KETERANGAN BARIS AKUN KAS = KETERANGAN TRANSAKSI
-- ------------------------------------------------------------
-- Masalah: jurnal dokumen (Uang Saku) menulis baris akun kas sebagai
--          "Kas neto US015-1226", sedangkan akun lawannya memakai
--          keterangan asli transaksi. Informasi jadi tidak simetris.
--
-- Perbaikan:
--   1. Definisi 3 fungsi diperbarui: baris akun kas memakai keterangan
--      transaksi (digabung '; ' bila >1 baris), fallback "Kas neto <bukti>".
--      Fungsi diambil dari pg_get_functiondef lalu di-patch teksnya,
--      jadi tidak perlu menyalin ulang seluruh body fungsi.
--   2. Backfill jurnal lama yang masih berbunyi "Kas neto <referensi>".
--
-- Idempoten: aman dijalankan berkali-kali.
-- ============================================================

-- 1) Patch definisi fungsi ------------------------------------
DO $$
DECLARE
    r      record;
    v_def  text;
    v_new  text;
BEGIN
    FOR r IN
        SELECT p.oid, p.proname
          FROM pg_proc p
         WHERE p.pronamespace = 'public'::regnamespace
           AND p.proname IN ('_rebuild_kas_doc_journal',
                             '_rebuild_kas_doc_journal_ex',
                             '_fold_kas_doc_journal')
    LOOP
        v_def := pg_get_functiondef(r.oid);

        -- (a) baris akun kas pada _rebuild_kas_doc_journal / _ex
        v_new := replace(
            v_def,
            '''Kas neto '' || COALESCE(p_bukti, '''') AS ket',
            'LEFT(COALESCE(NULLIF(a.ket, ''''), '
            || '''Kas neto '' || COALESCE(p_bukti, '''')), 500) AS ket'
        );

        -- (b) baris akun kas pada _fold_kas_doc_journal
        v_new := replace(
            v_new,
            'LEFT(''Kas neto '' || COALESCE(p_bukti, ''''), 500)',
            'LEFT(COALESCE(NULLIF(l.ket, ''''), '
            || '''Kas neto '' || COALESCE(p_bukti, '''')), 500)'
        );

        IF v_new <> v_def THEN
            EXECUTE v_new;
            RAISE NOTICE 'fase36: fungsi % diperbarui', r.proname;
        ELSE
            RAISE NOTICE 'fase36: fungsi % sudah benar, dilewati', r.proname;
        END IF;
    END LOOP;
END $$;

-- 2) Backfill jurnal lama -------------------------------------
-- Keterangan transaksi = gabungan keterangan baris kas_harian dokumen itu.
WITH k AS (
    SELECT kh.bukti_transaksi,
           kh.tanggal,
           kh.entity_id,
           LEFT(string_agg(DISTINCT NULLIF(trim(kh.keterangan), ''), '; '), 500) AS ket
      FROM public.kas_harian kh
     WHERE NOT COALESCE(kh.skip_journal, false)
     GROUP BY 1, 2, 3
)
UPDATE public.journal_details d
   SET description = k.ket
  FROM public.journals j
  JOIN k
    ON k.bukti_transaksi IS NOT DISTINCT FROM j.reference
   AND k.tanggal = j.tanggal
   AND k.entity_id IS NOT DISTINCT FROM j.entity_id
 WHERE d.journal_id = j.id
   AND d.description = 'Kas neto ' || j.reference
   AND COALESCE(k.ket, '') <> '';

-- 3) Verifikasi -----------------------------------------------
-- Harus 0 baris: tidak boleh ada lagi keterangan "Kas neto <ref>" yang
-- sebenarnya punya keterangan transaksi.
SELECT count(*) AS sisa_kas_neto
  FROM public.journal_details d
  JOIN public.journals j ON j.id = d.journal_id
 WHERE d.description = 'Kas neto ' || j.reference;
