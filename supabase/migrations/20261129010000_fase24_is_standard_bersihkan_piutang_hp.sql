-- ============================================================
-- FASE 24 — IS_STANDARD + BERSIHKAN PIUTANG HP DARI MAPPING
-- ------------------------------------------------------------
-- Tujuan:
--   1) Tambah kolom is_standard utk menandai baris mapping BAWAAN
--      (settingan yang sudah sesuai). Tombol Hapus di UI hanya muncul
--      utk baris tambahan (is_standard = false), bukan utk settingan
--      bawaan.
--   2) Hapus baris mapping "Piutang Hp" dari sumber potongan karena
--      jenis potongan tsb sudah dihapus dari tabel jenis_potongan.
-- ============================================================

ALTER TABLE public.kas_harian_akun_mapping
    ADD COLUMN IF NOT EXISTS is_standard boolean NOT NULL DEFAULT false;

-- semua baris yang sudah ada = settingan bawaan (standard)
UPDATE public.kas_harian_akun_mapping
SET is_standard = true;

-- hapus "Piutang Hp" dari mapping potongan (sudah tdk ada di jenis_potongan)
DELETE FROM public.kas_harian_akun_mapping
WHERE sumber_tabel = 'potongan' AND kategori = 'Piutang Hp';
