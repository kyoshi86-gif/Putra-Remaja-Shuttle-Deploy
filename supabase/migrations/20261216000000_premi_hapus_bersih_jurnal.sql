-- Hapus Premi Driver harus membersihkan kas harian DAN jurnalnya.
--
-- Masalah: frontend menghapus baris kas_harian dulu, baru dokumen
-- premi_driver. Saat kas dihapus, trigger jurnal membangun ulang jurnal
-- dokumen dari komponen yang masih ada; karena dokumen premi saat itu
-- belum terhapus, komponen e-toll non-tunai (FLEET FLAZZ) masih terbaca
-- sehingga jurnal hasil bangun-ulang isinya tinggal Biaya E-toll saja.
-- Sesudah premi sendiri dihapus tidak ada pemicu yang membersihkan
-- jurnal itu -> jurnal yatim (kasus PD-057-1226 dan PD-134-1226,
-- 7 & 14 Des 2026, dibersihkan manual di production 16 Des 2026).
--
-- Perbaikan: trigger AFTER DELETE pada premi_driver yang
--   1. menghapus sisa baris kas_harian dokumen premi ini (bila ada),
--   2. membangun ulang jurnal dokumennya (tanpa premi dan tanpa kas,
--      rebuild menghapus jurnal dan tidak membuat yang baru),
--   3. menghapus jurnal e-toll terpisah gaya lama (ETOLL:<id>) bila ada.
-- Berlaku untuk jalur hapus mana pun (frontend, SQL, API), bukan hanya
-- urutan hapus di halaman Premi Driver.

CREATE OR REPLACE FUNCTION public.tg_premi_driver_delete_bersih()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    -- 1) Sisa baris kas dokumen premi ini (frontend biasanya sudah
    --    menghapusnya duluan; ini jaring pengaman jalur lain).
    DELETE FROM public.kas_harian
     WHERE bukti_transaksi = OLD.no_premi_driver
       AND entity_id IS NOT DISTINCT FROM OLD.entity_id
       AND sumber_tabel IN ('premi_driver', 'perpal', 'potongan',
                            'realisasi_saku_header', 'realisasi_saku_sisa',
                            'realisasi_saku_item');

    -- 2) Bangun ulang jurnal dokumen: premi sudah terhapus dan kas sudah
    --    bersih, jadi rebuild menghapus jurnal lama (termasuk sisa
    --    e-toll yatim) dan tidak membuat jurnal baru.
    PERFORM public._rebuild_kas_doc_journal(
        OLD.no_premi_driver, OLD.tanggal, OLD.entity_id);

    -- 3) Jurnal e-toll terpisah gaya lama, bila masih ada.
    DELETE FROM public.journals
     WHERE posting_key = 'ETOLL:' || OLD.id::text;

    RETURN OLD;
END
$function$;

DROP TRIGGER IF EXISTS trg_premi_driver_delete_bersih ON public.premi_driver;
CREATE TRIGGER trg_premi_driver_delete_bersih
AFTER DELETE ON public.premi_driver
FOR EACH ROW EXECUTE FUNCTION public.tg_premi_driver_delete_bersih();
