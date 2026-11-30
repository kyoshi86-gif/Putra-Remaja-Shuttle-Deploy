-- ============================================================================
-- FASE 21 — INDEKS UNTUK KINERJA BUKU BESAR (GENERAL LEDGER)
-- ============================================================================
-- Masalah: query Buku Besar (journals + journal_details!inner) timeout 500
-- karena tabel journal_details tidak punya indeks pada kolom yang dipakai
-- untuk filter & join. PostgREST melakukan Seq Scan per-baris jurnal
-- (1530x scan 44.808 baris -> ~4,8 dtk, melebihi statement timeout 3 dtk).
--
-- Perbaikan: indeks btree pada:
--   - journal_details(account_id)  -> filter akun COA
--   - journal_details(journal_id)  -> join ke journals
-- ============================================================================

-- --- Kunci permanen untuk dev lokal ---
-- Schema public dimiliki pg_database_owner; hanya supabase_admin yang boleh
-- CREATE. Agar role postgres (dipakai psql/Studio/manual) bisa membuat objek
-- selamanya di dev lokal, beri izin CREATE pada schema public.
-- (Hanya untuk pengembangan lokal; produksi/cloud tetap memakai migration.)
GRANT CREATE ON SCHEMA public TO postgres;

CREATE INDEX IF NOT EXISTS idx_journal_details_account_id
  ON public.journal_details (account_id);

CREATE INDEX IF NOT EXISTS idx_journal_details_journal_id
  ON public.journal_details (journal_id);
